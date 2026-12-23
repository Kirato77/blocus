import Capacitor
import Network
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
        CAPPluginMethod(name: "closeSite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlisten", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "answer", returnType: CAPPluginReturnPromise)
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

    // MARK: The student's computer, on the same network: it calls, the page answers

    private static let longestMessage = 32_000_000
    // Everything below runs there, one thing at a time.
    private let network = DispatchQueue(label: "blocus.reseau")
    private var listener: NWListener?
    private var callers: [String: NWConnection] = [:]

    /// A new listener each time: iOS may have closed the last one while Blocus was away.
    @objc func listen(_ call: CAPPluginCall) {
        let name = UIDevice.current.name
        network.async { [self] in
            listener?.cancel()
            let settings = NWParameters.tcp
            settings.allowLocalEndpointReuse = true
            guard let port = NWEndpoint.Port(rawValue: UInt16(call.getInt("port") ?? 47636)), let opened = try? NWListener(using: settings, on: port) else { return call.reject("réseau indisponible") }
            opened.stateUpdateHandler = { state in
                switch state {
                case .ready:
                    call.resolve(["name": name, "addresses": Self.addresses()])
                case .failed(let error), .waiting(let error):
                    call.reject("iOS n’autorise pas Blocus à utiliser le réseau local (Réglages → Apps → Blocus → Réseau local) : \(error.localizedDescription)")
                default: break
                }
            }
            opened.newConnectionHandler = { [weak self] in self?.serve($0) }
            opened.start(queue: network)
            listener = opened
        }
    }

    @objc func unlisten(_ call: CAPPluginCall) {
        network.async { [self] in
            listener?.cancel()
            listener = nil
            call.resolve()
        }
    }

    /// One question, one answer: each is its length on 4 bytes, then its bytes, sealed by the page.
    private func serve(_ connection: NWConnection) {
        // Two at a time: anyone on the network can connect, and must not be able to fill the memory.
        guard callers.count < 2 else { return connection.cancel() }
        let id = UUID().uuidString
        callers[id] = connection
        connection.start(queue: network)
        connection.receive(minimumIncompleteLength: 4, maximumLength: 4) { [weak self] head, _, _, _ in
            let size = head?.reduce(0) { $0 << 8 | Int($1) } ?? 0
            guard let self, head?.count == 4, size > 0, size <= Self.longestMessage else { self?.leave(id); return }
            self.receive(id, connection, Data(), size)
        }
        network.asyncAfter(deadline: .now() + 60) { [weak self] in self?.leave(id) }
    }

    private func receive(_ id: String, _ connection: NWConnection, _ received: Data, _ size: Int) {
        guard received.count < size else {
            return notifyListeners("call", data: ["id": id, "data": received.base64EncodedString()])
        }
        connection.receive(minimumIncompleteLength: 1, maximumLength: min(1_048_576, size - received.count)) { [weak self] piece, _, _, _ in
            guard let self, let piece, !piece.isEmpty else { self?.leave(id); return }
            self.receive(id, connection, received + piece, size)
        }
    }

    private func leave(_ id: String) {
        callers.removeValue(forKey: id)?.cancel()
    }

    @objc func answer(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        let reply = Data(base64Encoded: call.getString("data") ?? "") ?? Data()
        network.async { [self] in
            call.resolve()
            guard let connection = callers[id], !reply.isEmpty else { return leave(id) }
            var size = UInt32(reply.count).bigEndian
            connection.send(content: Data(bytes: &size, count: 4) + reply, completion: .contentProcessed { [weak self] _ in self?.leave(id) })
        }
    }

    /// The addresses of this device on its networks, for a student who types one on the computer.
    private static func addresses() -> [String] {
        var first: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&first) == 0, let start = first else { return [] }
        defer { freeifaddrs(start) }
        return sequence(first: start, next: { $0.pointee.ifa_next }).compactMap { item in
            let entry = item.pointee
            guard let address = entry.ifa_addr, address.pointee.sa_family == UInt8(AF_INET), String(cString: entry.ifa_name).hasPrefix("en") else { return nil }
            var text = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            guard getnameinfo(address, socklen_t(address.pointee.sa_len), &text, socklen_t(text.count), nil, 0, NI_NUMERICHOST) == 0 else { return nil }
            return String(cString: text)
        }
    }
}
