import AuthenticationServices
import Capacitor
import UIKit

/// Sign in with Apple, native (App Store guideline 4.8). Asks Apple for the email scope only
/// and returns the identity token and authorization code to the page, which sends them to the
/// server (server/src/appleSignIn.ts). Never reads a name or an email from the credential.
///
/// The page calls `Capacitor.Plugins.AppAppleSignIn.start({ nonce })` and gets
/// `{ identityToken, authorizationCode }` back. `nonce` is base64url(SHA-256(raw nonce)): Apple
/// copies it into the identity token, and only the page holds the raw value the server checks.
///
/// Rejections (codes): "CANCELLED" when she closes Apple's sheet, "BUSY" while a sign-in is
/// already open, "FAILED" for everything else. The messages are fixed words, never a token.
@objc(AppAppleSignInPlugin)
public class AppAppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppAppleSignInPlugin"
    public let jsName = "AppAppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise)
    ]

    /// The open sign-in and Apple's controller for it; touched on the main thread only.
    private var pending: CAPPluginCall?
    private var controller: ASAuthorizationController?

    private static let nonceCharacters = Set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-".utf8)

    /// Is this a hashed nonce: exactly 43 characters of base64url (a SHA-256, no padding)?
    static func isHashedNonce(_ text: String) -> Bool {
        let bytes = Array(text.utf8)
        return bytes.count == 43 && bytes.allSatisfy { nonceCharacters.contains($0) }
    }

    @objc func start(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), AppAppleSignInPlugin.isHashedNonce(nonce) else {
            call.reject("Not a sign-in nonce.", "FAILED")
            return
        }

        DispatchQueue.main.async {
            if self.pending != nil {
                call.reject("A sign-in is already open.", "BUSY")
                return
            }
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.email]
            request.nonce = nonce
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            self.pending = call
            self.controller = controller
            controller.performRequests()
        }
    }

    /// Ends the open sign-in: hands back its call (once) and lets go of Apple's controller.
    private func finish(_ controller: ASAuthorizationController) -> CAPPluginCall? {
        guard controller === self.controller else { return nil }
        let call = pending
        pending = nil
        self.controller = nil
        return call
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = finish(controller) else { return }
        guard let apple = authorization.credential as? ASAuthorizationAppleIDCredential,
              let token = apple.identityToken.flatMap({ String(data: $0, encoding: .utf8) }), !token.isEmpty,
              let code = apple.authorizationCode.flatMap({ String(data: $0, encoding: .utf8) }), !code.isEmpty else {
            call.reject("Apple did not return a sign-in token.", "FAILED")
            return
        }
        call.resolve(["identityToken": token, "authorizationCode": code])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = finish(controller) else { return }
        if (error as? ASAuthorizationError)?.code == .canceled {
            call.reject("Cancelled.", "CANCELLED")
        } else {
            call.reject("The sign-in did not finish.", "FAILED")
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
