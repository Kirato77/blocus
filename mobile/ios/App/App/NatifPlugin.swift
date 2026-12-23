import Capacitor
import Security
import UIKit

/// What the page cannot do by itself: atomic writes, a safe place for the API key, opening a file it cannot show, the student's sites.
@objc(NatifPlugin)
class NatifPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentInteractionControllerDelegate {
    let identifier = "NatifPlugin"
    let jsName = "Natif"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copyImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copyText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pasteText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "site", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "evaluate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showSite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "closeSite", returnType: CAPPluginReturnPromise)
    ]

    private var preview: UIDocumentInteractionController?
    private var opened: SiteController?
    private let item: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "blocus",
        kSecAttrAccount as String: "cle-api"
    ]

    private func file(_ call: CAPPluginCall) -> URL {
        FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent(call.getString("path") ?? "")
    }

    /// `.atomic` writes beside the file, then takes its place: a crash leaves the old one or the new one.
    @objc func write(_ call: CAPPluginCall) {
        let target = file(call)
        do {
            try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data((call.getString("data") ?? "").utf8).write(to: target, options: .atomic)
            call.resolve()
        } catch {
            call.reject(error.localizedDescription, nil, error)
        }
    }

    /// In the Keychain of this device only. Any failure is reported: nothing is ever kept elsewhere.
    @objc func setKey(_ call: CAPPluginCall) {
        SecItemDelete(item as CFDictionary)
        let status = SecItemAdd(item.merging([
            kSecValueData as String: Data((call.getString("value") ?? "").utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]) { $1 } as CFDictionary, nil)
        status == errSecSuccess ? call.resolve() : reject(call, status)
    }

    @objc func getKey(_ call: CAPPluginCall) {
        var result: AnyObject?
        let status = SecItemCopyMatching(item.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &result)
        if status == errSecItemNotFound { return call.resolve() }
        guard status == errSecSuccess, let data = result as? Data, let value = String(data: data, encoding: .utf8) else { return reject(call, status) }
        call.resolve(["value": value])
    }

    @objc func removeKey(_ call: CAPPluginCall) {
        let status = SecItemDelete(item as CFDictionary)
        status == errSecSuccess || status == errSecItemNotFound ? call.resolve() : reject(call, status)
    }

    private func reject(_ call: CAPPluginCall, _ status: OSStatus) {
        call.reject("\(SecCopyErrorMessageString(status, nil) as String? ?? "erreur") (\(status))")
    }

    /// Word, PowerPoint, sound…: the system's own preview, which also hands the file to other apps.
    @objc func open(_ call: CAPPluginCall) {
        let target = file(call)
        DispatchQueue.main.async {
            let preview = UIDocumentInteractionController(url: target)
            preview.delegate = self
            self.preview = preview
            preview.presentPreview(animated: true) ? call.resolve() : call.reject("format inconnu")
        }
    }

    func documentInteractionControllerViewControllerForPreview(_ controller: UIDocumentInteractionController) -> UIViewController {
        bridge?.viewController ?? UIViewController()
    }

    /// The picture itself, for « Coller » in another app.
    @objc func copyImage(_ call: CAPPluginCall) {
        let file = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent(call.getString("path") ?? "")
        do {
            UIPasteboard.general.setData(try Data(contentsOf: file), forPasteboardType: "public.png")
            call.resolve()
        } catch {
            call.reject(error.localizedDescription, nil, error)
        }
    }

    @objc func copyText(_ call: CAPPluginCall) {
        UIPasteboard.general.string = call.getString("text") ?? ""
        call.resolve()
    }

    /// iOS asks the student first.
    @objc func pasteText(_ call: CAPPluginCall) {
        call.resolve(["text": UIPasteboard.general.string ?? ""])
    }

    /// Opens an address in the web view of the student's sites, and answers once it is loaded.
    @objc func site(_ call: CAPPluginCall) {
        guard let url = URL(string: call.getString("url") ?? ""), url.scheme == "https" else { return call.reject("adresse refusée") }
        DispatchQueue.main.async {
            guard let window = self.bridge?.viewController?.view.window else { return call.reject("écran absent") }
            let site = self.opened ?? SiteController()
            if self.opened == nil { site.attach(to: window) }
            self.opened = site
            site.load(url) { error in
                if let error { call.reject(error) } else { call.resolve() }
            }
        }
    }

    /// Runs a script there; a text is given back, anything else counts as nothing.
    @objc func evaluate(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let site = self.opened else { return call.resolve() }
            site.web.evaluateJavaScript(call.getString("script") ?? "") { value, _ in
                if let text = value as? String { call.resolve(["value": text]) } else { call.resolve() }
            }
        }
    }

    /// In front of the page, for the student to log in; answers when they are done.
    @objc func showSite(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let site = self.opened, let parent = self.bridge?.viewController else { return call.reject("aucun site ouvert") }
            site.show(host: call.getString("host") ?? "", from: parent) { call.resolve() }
        }
    }

    @objc func closeSite(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.opened?.remove()
            self.opened = nil
            call.resolve()
        }
    }
}
