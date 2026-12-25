import AppKit
import WebKit

final class ProfileBrowser: NSObject, WKNavigationDelegate, WKUIDelegate, NSWindowDelegate {
  let connectionScript: String
  let isLogin: Bool
  let step: String
  var hint = ""
  var confirmed = false
  var matches = 0
  let spinner = NSProgressIndicator()
  let id: UUID
  let label: String
  let page: WKWebView
  let win: NSWindow
  let message = NSTextField(labelWithString: "")
  let host = NSTextField(labelWithString: "")
  let finishButton = NSButton()
  let side = NSStackView()
  let callback: (Object) -> Void
  let inspector: String
  let root = URL(string: "https://chatgpt.com/")!
  let plans = URL(string: "https://chatgpt.com/#pricing")!
  var popups = [NSWindow]()
  var observing: NSKeyValueObservation?
  var started = Date()
  var completed = false, checking = false, interactive = false, opened = false, switched = false
  var generation = 0
  var first: Object?
  var switchTo = "business"
  var stable = "", repeats = 0
  var lastState = "unknown"
  var world = WKContentWorld.world(name: "OfferScoutPricing")
  init(
    id: UUID, label: String, mode: String, ui: URL, step: String = "", fresh: Bool = false,
    callback: @escaping (Object) -> Void
  ) {
    self.connectionScript =
      (try? String(contentsOf: ui.appendingPathComponent("connection.js"), encoding: .utf8)) ?? ""
    self.isLogin = mode == "login"
    self.step = step
    self.id = id
    self.label = label
    self.callback = callback
    self.inspector = ["scout.js", "inspect.js"].compactMap {
      try? String(contentsOf: ui.appendingPathComponent($0), encoding: .utf8)
    }.joined(separator: "\n")
    let cfg = WKWebViewConfiguration()
    cfg.websiteDataStore = WKWebsiteDataStore(forIdentifier: id)
    self.page = WKWebView(frame: .zero, configuration: cfg)
    let frame = NSScreen.main?.visibleFrame.size ?? CGSize(width: 1200, height: 830)
    self.win = NSWindow(
      contentRect: NSRect(
        x: 0, y: 0, width: min(1200, frame.width - 44), height: min(810, frame.height - 68)),
      styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false
    )
    super.init()
    win.isReleasedWhenClosed = false
    win.contentMinSize = NSSize(width: 780, height: 550)
    win.center()
    win.title = "Offer Scout  •  \(label)"
    win.delegate = self
    page.navigationDelegate = self
    page.uiDelegate = self
    page.allowsBackForwardNavigationGestures = true
    let panel = NSView()
    win.contentView = panel
    panel.addSubview(page)
    side.orientation = .horizontal
    side.alignment = .centerY
    side.spacing = 10
    let home = NSButton(title: "ChatGPT", target: self, action: #selector(goHome))
    let reload = NSButton(title: "Reload", target: self, action: #selector(refresh))
    let show = NSButton(title: "Plans", target: self, action: #selector(goPlans))
    spinner.style = .spinning
    spinner.controlSize = .small
    spinner.isDisplayedWhenStopped = false
    let cancel = NSButton(title: "Cancel", target: self, action: #selector(cancelSetup))
    finishButton.title = isLogin ? "I’m signed in" : "Done & check"
    finishButton.bezelStyle = .rounded
    finishButton.target = self
    finishButton.action = #selector(startCheck)
    finishButton.bezelColor = .systemIndigo
    var controls: [NSView] =
      isLogin
      ? [cancel, reload, spinner, message, finishButton]
      : [home, reload, show, spinner, message, finishButton]
    if isLogin && label.contains("@") {
      controls.insert(
        NSButton(title: "Copy email", target: self, action: #selector(copyAddress)), at: 2)
    }
    for item in controls { side.addArrangedSubview(item) }
    host.font = .monospacedSystemFont(ofSize: 12, weight: .medium)
    host.lineBreakMode = .byTruncatingTail
    host.textColor = .secondaryLabelColor
    message.lineBreakMode = .byTruncatingTail
    message.alignment = .center
    message.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    message.setContentHuggingPriority(.defaultLow, for: .horizontal)
    panel.addSubview(side)
    panel.addSubview(host)
    for v in [side, page, host] as [NSView] { v.translatesAutoresizingMaskIntoConstraints = false }
    NSLayoutConstraint.activate([
      side.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 14),
      side.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -14),
      side.topAnchor.constraint(equalTo: panel.topAnchor, constant: 8),
      host.leadingAnchor.constraint(equalTo: side.leadingAnchor),
      host.trailingAnchor.constraint(equalTo: side.trailingAnchor),
      host.topAnchor.constraint(equalTo: side.bottomAnchor, constant: 5),
      page.leadingAnchor.constraint(equalTo: panel.leadingAnchor),
      page.trailingAnchor.constraint(equalTo: panel.trailingAnchor),
      page.bottomAnchor.constraint(equalTo: panel.bottomAnchor),
      page.topAnchor.constraint(equalTo: host.bottomAnchor, constant: 8),
    ])
    observing = page.observe(\.url, options: [.new]) { [weak self] p, _ in
      self?.host.stringValue = p.url?.host.map { "https://" + $0 } ?? "Loading…"
    }
    interactive = mode != "scan"
    if interactive {
      message.stringValue =
        isLogin
        ? "Sign in below. Your offer check starts automatically."
        : "Choose Done & check to refresh this account."
      if isLogin { win.title = (step.isEmpty ? "Connect account" : step) + "  •  " + label }
      win.makeKeyAndOrderFront(nil)
      if isLogin {
        if fresh {
          page.load(URLRequest(url: URL(string: "https://chatgpt.com/auth/login")!))
        } else {
          goHome()
        }
        watchForLogin()
      } else {
        goPlans()
      }
    } else {
      panel.layoutSubtreeIfNeeded()
      startCheck()
    }
  }
  @objc func copyAddress() {
    guard isLogin && label.contains("@") && !checking else { return }
    let board = NSPasteboard.general
    board.clearContents()
    board.setString(label, forType: .string)
    message.stringValue = "Email copied. Paste it into ChatGPT with ⌘V."
  }
  @objc func cancelSetup() { finish(["state": "cancelled"]) }
  func watchForLogin() {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.25) { [weak self] in
      guard let self = self, !self.checking, !self.completed else { return }
      guard let url = self.page.url, url.scheme == "https", url.host == "chatgpt.com",
        url.path == "/",
        !self.popups.contains(where: { $0.isVisible })
      else {
        self.matches = 0
        self.watchForLogin()
        return
      }
      let js = "(()=>{\n" + self.connectionScript + "\nreturn connectionInfo();})()"
      self.page.evaluateJavaScript(js, in: nil, in: self.world) { [weak self] result in
        guard let self = self, !self.completed, !self.checking else { return }
        guard self.page.url == url, case .success(let value) = result, let value = value as? Object
        else {
          self.matches = 0
          self.watchForLogin()
          return
        }
        self.matches += 1
        if let hint = value["label"] as? String, !hint.isEmpty {
          self.hint = String(hint.prefix(254))
        }
        if self.matches >= 2 {
          self.confirmed = true
          self.startCheck()
        } else {
          self.watchForLogin()
        }
      }
    }
  }
  @objc func goHome() { if !checking { page.load(URLRequest(url: root)) } }
  @objc func refresh() { if !checking { page.reload() } }
  @objc func goPlans() { if !checking { page.load(URLRequest(url: plans)) } }
  @objc func startCheck() {
    guard !checking && !completed else { return }
    if isLogin && !confirmed {
      guard let url = page.url, url.host == "chatgpt.com", url.scheme == "https",
        !url.path.hasPrefix("/auth"), !popups.contains(where: { $0.isVisible })
      else {
        message.stringValue = "Finish signing in first. We’ll continue automatically."
        return
      }
    }
    checking = true
    started = Date()
    spinner.startAnimation(nil)
    message.stringValue = "Checking plan cards…"
    for case let b as NSButton in side.arrangedSubviews where b.action != #selector(cancelSetup) {
      b.isEnabled = false
    }
    if interactive && page.url?.host == "chatgpt.com" && page.url?.fragment == "pricing" {
      poll(after: 0.5)
    } else {
      page.load(
        URLRequest(url: plans, cachePolicy: .reloadRevalidatingCacheData, timeoutInterval: 60))
      poll(after: 2)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 70) { [weak self] in
      self?.finish(["state": "timeout"])
    }
  }
  func poll(after seconds: Double = 1.25) {
    guard checking && !completed else { return }
    generation += 1
    let number = generation
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in
      guard let self = self, self.generation == number, !self.completed else { return }
      let elapsed = Date().timeIntervalSince(self.started)
      if elapsed > 62 || (self.switched && elapsed > 16) {
        let state =
          ["login", "verify", "unreadable"].contains(self.lastState) ? self.lastState : "review"
        self.finish(["state": state])
        return
      }
      guard let url = self.page.url, url.scheme == "https", url.host == "chatgpt.com" else {
        if elapsed > 8, let h = self.page.url?.host, h.hasSuffix("openai.com") {
          self.finish(["state": "login"])
        } else {
          self.poll()
        }
        return
      }
      if url.path.hasPrefix("/auth/") {
        if elapsed > 5 { self.finish(["state": "login"]) } else { self.poll() }
        return
      }
      let action =
        self.switched
        ? "afterSwitch"
        : self.first != nil ? self.switchTo : (!self.opened && elapsed > 5 ? "open" : "read")
      let js = "(()=>{\n" + self.inspector + "\nreturn inspectPlans('" + action + "');})()"
      self.page.evaluateJavaScript(js, in: nil, in: self.world) { [weak self] result in
        guard let self = self, !self.completed, self.generation == number else { return }
        guard case .success(let value) = result, let value = value as? Object,
          let state = value["state"] as? String
        else {
          self.poll()
          return
        }
        self.lastState = state
        if state == "expanding" {
          self.message.stringValue = "Checking all personal plans…"
          self.repeats = 0
          self.poll(after: 1.4)
          return
        }
        if state == "opening" { self.opened = true }
        if state == "switching" {
          self.message.stringValue = "Checking Business…"
          self.switched = true
          self.started = Date()
          self.repeats = 0
          self.poll(after: 2)
          return
        }
        if (state == "login" || state == "verify") && elapsed > 5 {
          self.finish(["state": state])
          return
        }
        if state == "ready" {
          let names = (value["plans"] as? [String] ?? []).sorted()
          let offers = (value["offers"] as? [[String: String]] ?? []).map {
            ($0["plan"] ?? "") + ($0["deal"] ?? "")
          }.sorted()
          let prices = (value["prices"] as? [String: [String]] ?? [:]).values.flatMap { $0 }
            .sorted()
          let fingerprint = (names + offers + prices).joined(separator: "|")
          self.repeats = self.stable == fingerprint ? self.repeats + 1 : 1
          self.stable = fingerprint
          if self.repeats >= 2 {
            if self.first == nil && value["business"] as? Bool == true
              && (!names.contains("Business") || !names.contains("Plus"))
            {
              self.switchTo = names.contains("Business") ? "personal" : "business"
              self.first = value
              self.poll(after: 0.15)
              return
            }
            if self.first != nil
              && !names.contains(self.switchTo == "personal" ? "Plus" : "Business")
            {
              if !self.switched || elapsed > 7 {
                self.finish(["state": "review"])
                return
              }
            } else {
              self.finish(value)
              return
            }
          }
        } else {
          self.repeats = 0
        }
        if ["empty", "unknown", "unreadable", "review"].contains(state) && elapsed > 42
          && !self.page.isLoading
        {
          self.finish(["state": state == "unreadable" ? "unreadable" : "review"])
          return
        }
        self.poll()
      }
    }
  }
  func finish(_ value: Object) {
    if completed { return }
    completed = true
    checking = false
    var result = value
    if let p = first, (value["state"] as? String) != "cancelled" {
      var names = p["plans"] as? [String] ?? []
      var offers = p["offers"] as? [[String: String]] ?? []
      if (value["state"] as? String) == "ready" {
        names += value["plans"] as? [String] ?? []
        offers += value["offers"] as? [[String: String]] ?? []
      } else {
        result["state"] = "partial"
      }
      var prices = p["prices"] as? [String: [String]] ?? [:]
      if let next = value["prices"] as? [String: [String]] {
        prices.merge(next) { _, fresh in fresh }
      }
      if let period = p["period"] as? String, !period.isEmpty { result["period"] = period }
      result["prices"] = prices
      result["plans"] = Array(Set(names)).sorted()
      result["offers"] = offers
    }
    if isLogin {
      result["signedIn"] = confirmed
      if !hint.isEmpty { result["suggestion"] = hint }
    }
    observing = nil
    page.stopLoading()
    page.removeFromSuperview()
    win.contentView = nil
    for w in popups { w.close() }
    popups = []
    win.delegate = nil
    win.orderOut(nil)
    win.close()
    callback(result)
  }
  func windowShouldClose(_ sender: NSWindow) -> Bool {
    if sender == win {
      finish(["state": "cancelled"])
      return false
    }
    return true
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard action.targetFrame?.isMainFrame != false else {
      decisionHandler(.allow)
      return
    }
    guard let url = action.request.url else {
      decisionHandler(.cancel)
      return
    }
    if url.absoluteString == "about:blank" {
      decisionHandler(.allow)
      return
    }
    guard url.scheme == "https", let host = url.host else {
      decisionHandler(.cancel)
      return
    }
    if !interactive && host != "chatgpt.com" && !host.hasSuffix(".openai.com") {
      decisionHandler(.cancel)
      finish(["state": "review"])
      return
    }
    if webView !== page { webView.window?.title = "Sign in • https://" + host }
    decisionHandler(.allow)
  }
  func webView(
    _ webView: WKWebView, createWebViewWith cfg: WKWebViewConfiguration,
    for action: WKNavigationAction, windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    guard interactive && !checking && action.targetFrame == nil else { return nil }
    let popup = WKWebView(frame: .zero, configuration: cfg)
    popup.uiDelegate = self
    popup.navigationDelegate = self
    let w = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 570, height: 660),
      styleMask: [.titled, .resizable, .closable], backing: .buffered, defer: false)
    w.isReleasedWhenClosed = false
    w.contentView = popup
    w.center()
    w.makeKeyAndOrderFront(nil)
    w.title = "Sign in • " + (action.request.url?.host ?? "Loading…")
    popups.append(w)
    return popup
  }
  func webViewDidClose(_ webView: WKWebView) { if webView !== page { webView.window?.close() } }
  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    guard webView === page && (error as NSError).code != NSURLErrorCancelled else { return }
    if checking {
      finish(["state": "network"])
    } else {
      message.stringValue = "Could not load ChatGPT. Check your connection and choose Reload."
    }
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    if checking {
      finish(["state": "network"])
    } else {
      message.stringValue = "Page stopped responding. Choose Reload."
    }
  }
}
