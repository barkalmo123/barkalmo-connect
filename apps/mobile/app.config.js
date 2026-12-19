module.exports = ({ config }) => ({
  ...config,
  name: "Barkalmo Connect",
  slug: "barkalmo-connect",
  scheme: "barkalmoconnect",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "co.ke.barkalmo.connect"
  },
  android: {
    package: "co.ke.barkalmo.connect",
    adaptiveIcon: {
      backgroundColor: "#101c35"
    }
  },
  extra: {
    connectWebUrl: "https://barkalmo-connect.onrender.com",
    apiBaseUrl: "https://barkalmo-connect.onrender.com",
    ...(process.env.EAS_PROJECT_ID
      ? { eas: { projectId: process.env.EAS_PROJECT_ID } }
      : {})
  }
});
