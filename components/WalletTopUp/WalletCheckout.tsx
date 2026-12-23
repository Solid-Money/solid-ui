// Platform default (bundler/TS): the web frame. Metro resolves
// WalletCheckout.android.tsx on Android (the checkout in a Custom Tab, where
// Google Pay can run) and WalletCheckout.native.tsx on iOS, so Wirex's web
// package never reaches the app bundle and its native SDK never reaches the web.
export { default, WalletCheckout } from './WalletCheckout.web';
