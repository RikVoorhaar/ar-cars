/** Types for the parts of js-aruco2 (CommonJS) that we use. Import it as a default export only. */
declare module 'js-aruco2' {
  interface Pt {
    x: number;
    y: number;
  }
  export interface ArucoDictionary {
    /** One string of nBits '0'/'1' per id, row by row. '1' is white. */
    codeList: string[];
    nBits: number;
    /** Inner size plus the black border: 8 for a 6x6 code. */
    markSize: number;
    /** Codes at a hamming distance below this are accepted. */
    tau: number;
    generateSVG(id: number): string;
  }
  export interface ArucoDetector {
    dictionary: ArucoDictionary;
    findCandidates(contours: Pt[][], minSize: number, epsilon: number, minLength: number): Pt[][];
    clockwiseCorners(candidates: Pt[][]): Pt[][];
    notTooNear(candidates: Pt[][], minDist: number): Pt[][];
  }
  const jsAruco: {
    AR: {
      Dictionary: new (name: string) => ArucoDictionary;
      Detector: new (config?: {
        dictionaryName?: string;
        maxHammingDistance?: number;
      }) => ArucoDetector;
    };
  };
  export default jsAruco;
}

declare module 'js-aruco2/src/cv.js' {
  const cv: {
    CV: {
      /** `binary` is scratch space of (width + 2) * (height + 2). */
      findContours(
        image: { width: number; height: number; data: ArrayLike<number> },
        binary: Int32Array,
      ): { x: number; y: number }[][];
    };
  };
  export default cv;
}
