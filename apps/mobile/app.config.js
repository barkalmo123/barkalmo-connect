const base = require("./app.json");

module.exports = ({ config }) => {
  const projectId = process.env.EAS_PROJECT_ID;
  return {
    ...base.expo,
    ...config,
    extra: {
      ...base.expo.extra,
      ...config?.extra,
      ...(projectId ? { eas: { projectId } } : {})
    }
  };
};
