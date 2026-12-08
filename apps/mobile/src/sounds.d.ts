// A sound file in assets/sounds, as Metro bundles it: an asset id for expo-audio (#242)
declare module "*.wav" {
  const asset: number;
  export default asset;
}
