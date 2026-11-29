/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as authActions from "../authActions.js";
import type * as board from "../board.js";
import type * as chat from "../chat.js";
import type * as co from "../co.js";
import type * as crons from "../crons.js";
import type * as den from "../den.js";
import type * as fight from "../fight.js";
import type * as gym from "../gym.js";
import type * as http from "../http.js";
import type * as lib_coelo from "../lib/coelo.js";
import type * as lib_gymcore from "../lib/gymcore.js";
import type * as lib_ops from "../lib/ops.js";
import type * as lib_questcore from "../lib/questcore.js";
import type * as lib_team from "../lib/team.js";
import type * as lib_thaytext from "../lib/thaytext.js";
import type * as lib_top3core from "../lib/top3core.js";
import type * as people from "../people.js";
import type * as petAuth from "../petAuth.js";
import type * as photos from "../photos.js";
import type * as quest from "../quest.js";
import type * as relayAuth from "../relayAuth.js";
import type * as scores from "../scores.js";
import type * as settings from "../settings.js";
import type * as splendor from "../splendor.js";
import type * as splendorBot from "../splendorBot.js";
import type * as splendorBotHard from "../splendorBotHard.js";
import type * as sync from "../sync.js";
import type * as thay from "../thay.js";
import type * as top3 from "../top3.js";
import type * as voice from "../voice.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  authActions: typeof authActions;
  board: typeof board;
  chat: typeof chat;
  co: typeof co;
  crons: typeof crons;
  den: typeof den;
  fight: typeof fight;
  gym: typeof gym;
  http: typeof http;
  "lib/coelo": typeof lib_coelo;
  "lib/gymcore": typeof lib_gymcore;
  "lib/ops": typeof lib_ops;
  "lib/questcore": typeof lib_questcore;
  "lib/team": typeof lib_team;
  "lib/thaytext": typeof lib_thaytext;
  "lib/top3core": typeof lib_top3core;
  people: typeof people;
  petAuth: typeof petAuth;
  photos: typeof photos;
  quest: typeof quest;
  relayAuth: typeof relayAuth;
  scores: typeof scores;
  settings: typeof settings;
  splendor: typeof splendor;
  splendorBot: typeof splendorBot;
  splendorBotHard: typeof splendorBotHard;
  sync: typeof sync;
  thay: typeof thay;
  top3: typeof top3;
  voice: typeof voice;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
