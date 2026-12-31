declare module 'heic-decode' {
  interface DecodedHeicImage {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  }

  function decode(options: { buffer: Uint8Array | ArrayBuffer }): Promise<DecodedHeicImage>;

  export default decode;
}
