// EXPO_PUBLIC_APP_VARIANT=delivery या customer पर अलग ऐप बनता है; वरना app.json जस का तस
const fs = require('fs');

// Firebase से डाउनलोड की गई फ़ाइल रखते ही push चालू होगा
// फ़ाइल में जिस ऐप का package दर्ज है, सिर्फ़ उसी build में लगती है (वरना build टूट जाता है)
const services = fs.existsSync('./google-services.json') ? require('./google-services.json') : null;
const firebase = name => services?.client.some(c => c.client_info.android_client_info.package_name === name)
  ? { googleServicesFile: './google-services.json' } : {};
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
    return { ...config, plugins: withSound(config), android: { ...config.android, ...firebase(config.android.package) } };
  }
  return {
    ...config,
    name: 'ZESTO Delivery',
    icon: './assets/icon-delivery.png',
    plugins: withSound(config),
    android: {
      ...config.android,
      package: 'com.foodexpress.delivery',
      ...firebase('com.foodexpress.delivery'),
      adaptiveIcon: {
        ...config.android.adaptiveIcon,
        foregroundImage: './assets/adaptive-icon-delivery.png'
      },
      versionCode: Number(process.env.GITHUB_RUN_NUMBER || 1)
    }
  };
};
