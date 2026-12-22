import Capacitor
import Security
import UIKit

/// What the page cannot do by itself: atomic writes, a safe place for the API key, opening a file it cannot show.
@objc(NatifPlugin)
class NatifPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentInteractionControllerDelegate {
    let identifier = "NatifPlugin"
    let jsName = "Natif"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]

    private var preview: UIDocumentInteractionController?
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
}
