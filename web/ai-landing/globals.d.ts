interface Window {
  /** The app's files, for when this page hands over to it. Written by scripts/ai-landing.mjs. */
  __SOLID_APP__?: { scripts: string[]; styles: string[] };
}

declare module 'landing:asset-hashes' {
  export const assetHashes: Record<string, string>;
}

declare module 'react-dom/client' {
  export const createRoot: (container: Element) => { render: (node: React.ReactNode) => void };
}
declare module 'react-dom/server' {
  export const renderToString: (node: React.ReactNode) => string;
}

/** Only the standalone web build imports these assets by URL. */
declare module '*?url' {
  const url: string;
  export default url;
}
