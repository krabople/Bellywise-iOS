import { registerRootComponent } from 'expo';

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

// Give iOS a frame to present before initialising the journal and catalogue.
function Launch() {
  const [App, setApp] = useState<typeof import('./App').default | null>(null);
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const root = (require('./App') as typeof import('./App')).default;
        setApp(() => root);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  if (App) return React.createElement(App);
  return React.createElement(View, { style: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8f7f3' } },
    React.createElement(Text, { style: { fontFamily: 'Georgia', fontSize: 36, color: '#234438', marginBottom: 16 } }, 'bellywise'),
    React.createElement(ActivityIndicator, { color: '#315944' }));
}
registerRootComponent(Launch);
