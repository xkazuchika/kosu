import { resolvePublicHost } from "./install/common.mjs";

// react-router-serve に渡すビルド。HTTPSのプロキシ越しではアプリから見たURLが
// http になり、React Routerの送信元の確認で拒否されるため、公開URLのホストを許可する。
export * from "../build/server/index.js";

const publicHost = resolvePublicHost(process.env);

export const allowedActionOrigins = publicHost ? [publicHost] : [];
