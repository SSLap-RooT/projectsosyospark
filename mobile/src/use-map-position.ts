import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import type { MapPoint } from '@sosyospark/contracts';

// Local display only. Sharing and anonymous counting have separate consent and lifetimes.
export function useMapPosition() {
  const [me, locate] = useState<MapPoint | null>(null);
  const [focus, center] = useState<MapPoint | null>(null);
  const [revision, restart] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let generation = 0;
    let subscription: Location.LocationSubscription | undefined;
    function stop() {
      generation++;
      subscription?.remove();
      subscription = undefined;
    }
    async function start() {
      stop();
      const token = generation;
      let first = true;
      const failed = () => {
        if (generation === token) {
          locate(null);
          setUnavailable(true);
        }
      };
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (token !== generation || !permission.granted) return;
        const watch = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 4000 },
          ({ coords, timestamp }) => {
            if (
              token !== generation ||
              timestamp < Date.now() - 60000 ||
              !Number.isFinite(coords.latitude) ||
              !Number.isFinite(coords.longitude)
            )
              return;
            const point = { latitude: coords.latitude, longitude: coords.longitude };
            setUnavailable(false);
            locate(point);
            if (first) {
              center(point);
              first = false;
            }
          },
          failed,
        );
        if (token !== generation) watch.remove();
        else subscription = watch;
      } catch {
        failed();
      }
    }
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else {
        stop();
        locate(null);
        center(null);
        setUnavailable(false);
      }
    });
    if (!AppState.currentState || AppState.currentState === 'active') void start();
    return () => {
      listener.remove();
      stop();
    };
  }, [revision]);
  return {
    me,
    focus,
    center,
    unavailable,
    recenter: () => {
      if (me) center({ ...me });
      else restart((n) => n + 1);
    },
  };
}
