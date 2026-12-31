// EXPO_PUBLIC_APP_VARIANT=delivery या customer पर अलग ऐप बनता है; वरना app.json जस का तस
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
