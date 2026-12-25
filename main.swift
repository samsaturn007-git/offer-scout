import AppKit
import Foundation
import WebKit

typealias Object = [String: Any]
func json(_ value: Any) -> Data {
  (try? JSONSerialization.data(withJSONObject: value)) ?? Data("{}".utf8)
}

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandlerWithReply,
  WKNavigationDelegate
{
  var window: NSWindow!
  var web: WKWebView!
  var browser: ProfileBrowser?
  let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("Offer Scout")
  var file: URL { folder.appendingPathComponent("profiles.json") }
  let ui = Bundle.main.resourceURL!.appendingPathComponent("ui")
  func applicationDidFinishLaunching(_ note: Notification) {
    let menu = NSMenu()
    for (label, entries) in [
      ("Offer Scout", [("Quit Offer Scout", "terminate:", "q")]),
      (
        "Edit",
        [
          ("Undo", "undo:", "z"), ("Redo", "redo:", "Z"), ("Cut", "cut:", "x"),
          ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a"),
        ]
      ), ("Window", [("Minimize", "performMiniaturize:", "m"), ("Close", "performClose:", "w")]),
    ] {
      let child = NSMenu(title: label)
      for (name, action, key) in entries {
        child.addItem(withTitle: name, action: NSSelectorFromString(action), keyEquivalent: key)
      }
      let item = NSMenuItem()
      menu.addItem(item)
      item.submenu = child
    }
    let fileMenu = NSMenu(title: "File")
    for (title, key, selector) in [
      ("Add Account", "n", #selector(addAccount)),
      ("Add Several Accounts", "N", #selector(addSeveral)),
    ] {
      let command = fileMenu.addItem(withTitle: title, action: selector, keyEquivalent: key)
      command.target = self
    }
    let find = menu.item(at: 1)?.submenu?.addItem(
      withTitle: "Find Account", action: #selector(findAccount), keyEquivalent: "f")
    find?.target = self
    let fileItem = NSMenuItem()
    menu.insertItem(fileItem, at: 1)
    fileItem.submenu = fileMenu
    NSApp.mainMenu = menu
    let cfg = WKWebViewConfiguration()
    cfg.websiteDataStore = .nonPersistent()
    cfg.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "scout")
    web = WKWebView(frame: .zero, configuration: cfg)
    web.navigationDelegate = self
    let frame = NSScreen.main?.visibleFrame.size ?? CGSize(width: 1150, height: 800)
    window = NSWindow(
      contentRect: NSRect(
        x: 0, y: 0, width: min(1100, frame.width - 50), height: min(718, frame.height - 65)),
      styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false
    )
    window.title = "Offer Scout"
    window.delegate = self
    window.contentMinSize = NSSize(width: 845, height: 540)
    window.contentView = web
    window.center()
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    web.loadFileURL(ui.appendingPathComponent("index.html"), allowingReadAccessTo: ui)
    Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
      self?.web.evaluateJavaScript("window.tick?.()")
    }
  }
  @objc func findAccount() { web.evaluateJavaScript("window.focusSearch?.()") }
  @objc func addAccount() { web.evaluateJavaScript("window.startSetup?.(false)") }
  @objc func addSeveral() { web.evaluateJavaScript("window.startSetup?.(true)") }
  func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    if let win = browser?.win, win.isVisible || win.isMiniaturized {
      win.makeKeyAndOrderFront(nil)
    } else {
      window.makeKeyAndOrderFront(nil)
    }
    return true
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    decisionHandler(
      action.request.url?.standardizedFileURL
        == ui.appendingPathComponent("index.html").standardizedFileURL ? .allow : .cancel)
  }
  func userContentController(
    _ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler: @escaping (Any?, String?) -> Void
  ) {
    guard message.frameInfo.isMainFrame, let m = message.body as? Object,
      let action = m["action"] as? String
    else {
      replyHandler(nil, "Invalid request")
      return
    }
    func send(_ o: Object) { replyHandler(o, nil) }
    switch action {
    case "load":
      if !FileManager.default.fileExists(atPath: file.path) {
        send([:])
        return
      }
      guard let d = try? Data(contentsOf: file),
        let v = try? JSONSerialization.jsonObject(with: d) as? Object
      else {
        send(["error": "Cannot read profiles.json. No changes saved."])
        return
      }
      send(v)
    case "save":
      guard let v = m["value"] as? Object else {
        send(["error": "Missing data"])
        return
      }
      do {
        try FileManager.default.createDirectory(
          at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        try json(v).write(to: file, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
        send([:])
      } catch { send(["error": "Could not save your account list on disk."]) }
    case "browser", "remove":
      guard let raw = m["id"] as? String, let id = UUID(uuidString: raw),
        id.uuidString != "00000000-0000-0000-0000-000000000000"
      else {
        send(["state": "invalid"])
        return
      }
      guard browser == nil else {
        send(["state": "busy"])
        return
      }
      if action == "remove" {
        let store = WKWebsiteDataStore(forIdentifier: id)
        store.removeData(
          ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast
        ) {
          send([:])
          DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
            WKWebsiteDataStore.remove(forIdentifier: id) { _ in }
          }
        }
        return
      }
      let label = String((m["email"] as? String ?? "ChatGPT").prefix(254))
      let mode = m["mode"] as? String ?? "login"
      browser = ProfileBrowser(
        id: id, label: label, mode: mode, ui: ui, step: m["step"] as? String ?? "",
        fresh: m["fresh"] as? Bool ?? false
      ) { [weak self] result in
        self?.browser = nil
        if mode != "scan" { self?.window.makeKeyAndOrderFront(nil) }
        send(result)
      }
    case "focus":
      if let win = browser?.win, win.isVisible || win.isMiniaturized {
        win.deminiaturize(nil)
        win.makeKeyAndOrderFront(nil)
      }
      send([:])
    case "stop":
      browser?.finish(["state": "cancelled"])
      send([:])
    case "help":
      NSWorkspace.shared.open(
        URL(
          string:
            "https://help.openai.com/en/articles/8381046-chatgpt-promotional-subscriptionsfree-trial-invites-faq"
        )!)
      send([:])
    case "terms":
      NSWorkspace.shared.open(URL(string: "https://openai.com/policies/terms-of-use/")!)
      send([:])
    case "badge":
      let count = m["count"] as? Int ?? 0
      NSApp.dockTile.badgeLabel = count > 0 ? "\(count)" : nil
      send([:])
    default: replyHandler(nil, "Unknown action")
    }
  }
}
let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
