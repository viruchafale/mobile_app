export type MainTabParamList = {
  Home: undefined;
  Predict:
    | {
        presetOrigin?: {
          name: string;
          latitude: number;
          longitude: number;
        };
      }
    | undefined;
  Reports:
    | {
        presetLocation?: {
          name: string;
          latitude: number;
          longitude: number;
        };
      }
    | undefined;
  Analytics: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  RouteCompare:
    | {
        originName: string;
        originLat: number;
        originLng: number;
        destinationName: string;
        destinationLat: number;
        destinationLng: number;
        departureTime?: string;
      }
    | undefined;
};
