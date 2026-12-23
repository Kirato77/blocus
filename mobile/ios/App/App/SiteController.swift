import UIKit
import WebKit

/// The student's sites (Moodle, shared documents), behind Blocus's page and in front of it only while they log in.
/// This web view has no bridge: a site cannot reach the phone or the API key through it.
class SiteController: UIViewController, WKNavigationDelegate {
    let web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
    private var loading: ((String?) -> Void)?
    private var closed: (() -> Void)?
    private var first: WKBackForwardListItem?

    override func loadView() {
        web.navigationDelegate = self
        view = web
    }

    /// WebKit only runs a page that is in a window.
    func attach(to window: UIWindow) {
        view.frame = window.bounds
        view.accessibilityElementsHidden = true
        window.insertSubview(view, at: 0)
    }

    func load(_ url: URL, done: @escaping (String?) -> Void) {
        finish("remplacé")
        loading = done
        web.load(URLRequest(url: url))
    }

    private func finish(_ error: String?) {
        let waiting = loading
        loading = nil
        waiting?(error)
    }

    func show(host: String, from parent: UIViewController, done: @escaping () -> Void) {
        closed = done
        view.removeFromSuperview()
        view.accessibilityElementsHidden = false
        navigationItem.title = host
        navigationItem.prompt = "Connecte-toi, puis touche « Terminé »."
        navigationItem.leftBarButtonItem = UIBarButtonItem(image: UIImage(systemName: "chevron.backward"), primaryAction: UIAction { [weak self] _ in self?.back() })
        navigationItem.leftBarButtonItem?.accessibilityLabel = "Page précédente"
        navigationItem.rightBarButtonItem = UIBarButtonItem(title: "Terminé", primaryAction: UIAction { [weak self] _ in self?.hide(keep: true) })
        let sheet = UINavigationController(rootViewController: self)
        // Only « Terminé » closes it: a swipe would leave the page waiting.
        sheet.isModalInPresentation = true
        parent.present(sheet, animated: true)
    }

    /// Never to the site asked for before this one.
    private func back() {
        if web.backForwardList.currentItem !== first { web.goBack() }
    }

    private func hide(keep: Bool) {
        let window = keep ? view.window : nil
        let sheet = navigationController
        sheet?.dismiss(animated: true) {
            sheet?.viewControllers = []
            if let window { self.attach(to: window) }
            let waiting = self.closed
            self.closed = nil
            waiting?()
        }
    }

    func remove() {
        finish("fermé")
        web.stopLoading()
        if closed == nil { view.removeFromSuperview() } else { hide(keep: false) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if loading != nil { first = webView.backForwardList.currentItem }
        finish(nil)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fail(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error)
    }

    /// iOS stops a page that takes too much memory, without any other sign.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        finish("la page s’est arrêtée")
    }

    private func fail(_ error: Error) {
        // Another page took its place: that one will finish.
        if (error as NSError).code != NSURLErrorCancelled { finish(error.localizedDescription) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        // A link meant for a new tab opens here.
        if action.targetFrame == nil {
            decisionHandler(.cancel)
            if action.request.url?.scheme == "https" { webView.load(action.request) }
            return
        }
        let allowed = action.targetFrame?.isMainFrame == false || ["https", "about"].contains(action.request.url?.scheme)
        decisionHandler(allowed ? .allow : .cancel)
    }
}
