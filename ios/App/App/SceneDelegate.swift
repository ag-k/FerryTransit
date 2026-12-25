import UIKit
import Capacitor
import UserNotifications

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = CAPBridgeViewController()
        self.window = window
        window.makeKeyAndVisible()
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: options)

        if options.notificationResponse?.notification.request.content.userInfo["type"] as? String == "service-status",
           let url = URL(string: "ferrytransit://app/status") {
            let application = UIApplication.shared
            _ = ApplicationDelegateProxy.shared.application(application, open: url, options: [:])
            (application.delegate as? AppDelegate)?.navigateToDeepLinkIfNeeded(url)
        }
    }

    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: contexts)
        navigateToDeepLink(contexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    private func navigateToDeepLink(_ contexts: Set<UIOpenURLContext>) {
        guard let url = contexts.first(where: { $0.url.scheme == "ferrytransit" })?.url else { return }
        (UIApplication.shared.delegate as? AppDelegate)?.navigateToDeepLinkIfNeeded(url)
    }
}
