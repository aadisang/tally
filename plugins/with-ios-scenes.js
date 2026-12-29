const { withAppDelegate, withInfoPlist } = require("expo/config-plugins");

// Expo SDK 57 provides the scene delegate, but its template still starts
// React Native in AppDelegate. iOS 27 requires the scene to own the window.
module.exports = function withIosScenes(config) {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: "Default Configuration",
            UISceneDelegateClassName: "EXExpoAppSceneDelegate",
          },
        ],
      },
    };
    return mod;
  });

  return withAppDelegate(config, (mod) => {
    const source = mod.modResults.contents;
    if (source.includes("ExpoReactNativeFactoryProvider")) return mod;

    const declaration = "class AppDelegate: ExpoAppDelegate {";
    const startup = `#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif`;

    if (!source.includes(declaration) || !source.includes(startup)) {
      throw new Error("Expo AppDelegate changed. Check iOS scene setup before rebuilding Tally.");
    }
    mod.modResults.contents = source
      .replace(declaration, "class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {")
      .replace(startup, "");
    return mod;
  });
};
