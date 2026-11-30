// app.config.js — app.json plus one build-time override.
// STUDIA_ANDROID_ARCHS (comma-separated, e.g. "arm64-v8a") replaces expo-build-properties'
// android.buildArchs, so one EAS profile can build an arm64-only APK while the default stays universal.
module.exports = ({ config }) => {
  const archs = process.env.STUDIA_ANDROID_ARCHS;
  if (!archs) return config;
  const buildArchs = archs.split(",").map((a) => a.trim()).filter(Boolean);
  return {
    ...config,
    plugins: config.plugins.map((p) =>
      Array.isArray(p) && p[0] === "expo-build-properties"
        ? [p[0], { ...p[1], android: { ...p[1]?.android, buildArchs } }]
        : p,
    ),
  };
};
