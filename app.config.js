// EXPO_PUBLIC_APP_VARIANT=delivery पर अलग "ZESTO Delivery" ऐप बनता है; वरना app.json जस का तस
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_APP_VARIANT !== 'delivery') return config;
  return {
    ...config,
    name: 'ZESTO Delivery',
    icon: './assets/icon-delivery.png',
    android: {
      ...config.android,
      package: 'com.foodexpress.delivery',
      adaptiveIcon: {
        ...config.android.adaptiveIcon,
        foregroundImage: './assets/adaptive-icon-delivery.png'
      },
      versionCode: Number(process.env.GITHUB_RUN_NUMBER || 1)
    }
  };
};
