// EXPO_PUBLIC_APP_VARIANT=delivery या customer पर अलग ऐप बनता है; वरना app.json जस का तस
const fs = require('fs');

// Firebase से डाउनलोड की गई फ़ाइल रखते ही push चालू होगा
const firebase = fs.existsSync('./google-services.json') ? { googleServicesFile: './google-services.json' } : {};
const withSound = config => [...(config.plugins || []), ['expo-notifications', { sounds: ['./assets/ringtone.wav'] }]];

module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_APP_VARIANT === 'customer') {
    return {
      ...config,
      name: 'ZESTO Food',
      android: {
        ...config.android,
        package: 'com.foodexpress.customer',
        versionCode: Number(process.env.GITHUB_RUN_NUMBER || 1)
      }
    };
  }
  // मुख्य ऐप (मालिक और स्टाफ)
  if (process.env.EXPO_PUBLIC_APP_VARIANT !== 'delivery') {
    return { ...config, plugins: withSound(config), android: { ...config.android, ...firebase } };
  }
  return {
    ...config,
    name: 'ZESTO Delivery',
    icon: './assets/icon-delivery.png',
    plugins: withSound(config),
    android: {
      ...config.android,
      package: 'com.foodexpress.delivery',
      ...firebase,
      adaptiveIcon: {
        ...config.android.adaptiveIcon,
        foregroundImage: './assets/adaptive-icon-delivery.png'
      },
      versionCode: Number(process.env.GITHUB_RUN_NUMBER || 1)
    }
  };
};
