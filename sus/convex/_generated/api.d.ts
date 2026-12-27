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
import type * as crons from "../crons.js";
import type * as defaultContent from "../defaultContent.js";
import type * as defaultDoublePacks from "../defaultDoublePacks.js";
import type * as defaultDrawingPacks from "../defaultDrawingPacks.js";
import type * as defaultOrderPacks from "../defaultOrderPacks.js";
import type * as defaultPairPacks from "../defaultPairPacks.js";
import type * as defaultScalePacks from "../defaultScalePacks.js";
import type * as defaultThemePacks from "../defaultThemePacks.js";
import type * as defaultWordPacks from "../defaultWordPacks.js";
import type * as feedback from "../feedback.js";
import type * as game_access from "../game/access.js";
import type * as game_api from "../game/api.js";
import type * as game_asking from "../game/asking.js";
import type * as game_bots from "../game/bots.js";
import type * as game_caller from "../game/caller.js";
import type * as game_cast from "../game/cast.js";
import type * as game_city from "../game/city.js";
import type * as game_cityView from "../game/cityView.js";
import type * as game_content from "../game/content.js";
import type * as game_core from "../game/core.js";
import type * as game_departures from "../game/departures.js";
import type * as game_errors from "../game/errors.js";
import type * as game_finish from "../game/finish.js";
import type * as game_gazette from "../game/gazette.js";
import type * as game_haunts from "../game/haunts.js";
import type * as game_ink from "../game/ink.js";
import type * as game_janitor from "../game/janitor.js";
import type * as game_jobs from "../game/jobs.js";
import type * as game_letter from "../game/letter.js";
import type * as game_lives from "../game/lives.js";
import type * as game_lobby from "../game/lobby.js";
import type * as game_machine from "../game/machine.js";
import type * as game_match from "../game/match.js";
import type * as game_modes_city from "../game/modes/city.js";
import type * as game_modes_definition from "../game/modes/definition.js";
import type * as game_modes_double from "../game/modes/double.js";
import type * as game_modes_draw from "../game/modes/draw.js";
import type * as game_modes_index from "../game/modes/index.js";
import type * as game_modes_letter from "../game/modes/letter.js";
import type * as game_modes_master from "../game/modes/master.js";
import type * as game_modes_question from "../game/modes/question.js";
import type * as game_modes_scale from "../game/modes/scale.js";
import type * as game_modes_shared from "../game/modes/shared.js";
import type * as game_modes_sister from "../game/modes/sister.js";
import type * as game_modes_three from "../game/modes/three.js";
import type * as game_modes_word from "../game/modes/word.js";
import type * as game_moves from "../game/moves.js";
import type * as game_orders from "../game/orders.js";
import type * as game_presence from "../game/presence.js";
import type * as game_quiz from "../game/quiz.js";
import type * as game_roster from "../game/roster.js";
import type * as game_scale from "../game/scale.js";
import type * as game_seating from "../game/seating.js";
import type * as game_sillyPicks from "../game/sillyPicks.js";
import type * as game_social from "../game/social.js";
import type * as game_text from "../game/text.js";
import type * as game_types from "../game/types.js";
import type * as game_typing from "../game/typing.js";
import type * as game_validators from "../game/validators.js";
import type * as game_view from "../game/view.js";
import type * as history from "../history.js";
import type * as http from "../http.js";
import type * as meta from "../meta.js";
import type * as packs from "../packs.js";
import type * as profiles from "../profiles.js";
import type * as readyQuestions from "../readyQuestions.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  crons: typeof crons;
  defaultContent: typeof defaultContent;
  defaultDoublePacks: typeof defaultDoublePacks;
  defaultDrawingPacks: typeof defaultDrawingPacks;
  defaultOrderPacks: typeof defaultOrderPacks;
  defaultPairPacks: typeof defaultPairPacks;
  defaultScalePacks: typeof defaultScalePacks;
  defaultThemePacks: typeof defaultThemePacks;
  defaultWordPacks: typeof defaultWordPacks;
  feedback: typeof feedback;
  "game/access": typeof game_access;
  "game/api": typeof game_api;
  "game/asking": typeof game_asking;
  "game/bots": typeof game_bots;
  "game/caller": typeof game_caller;
  "game/cast": typeof game_cast;
  "game/city": typeof game_city;
  "game/cityView": typeof game_cityView;
  "game/content": typeof game_content;
  "game/core": typeof game_core;
  "game/departures": typeof game_departures;
  "game/errors": typeof game_errors;
  "game/finish": typeof game_finish;
  "game/gazette": typeof game_gazette;
  "game/haunts": typeof game_haunts;
  "game/ink": typeof game_ink;
  "game/janitor": typeof game_janitor;
  "game/jobs": typeof game_jobs;
  "game/letter": typeof game_letter;
  "game/lives": typeof game_lives;
  "game/lobby": typeof game_lobby;
  "game/machine": typeof game_machine;
  "game/match": typeof game_match;
  "game/modes/city": typeof game_modes_city;
  "game/modes/definition": typeof game_modes_definition;
  "game/modes/double": typeof game_modes_double;
  "game/modes/draw": typeof game_modes_draw;
  "game/modes/index": typeof game_modes_index;
  "game/modes/letter": typeof game_modes_letter;
  "game/modes/master": typeof game_modes_master;
  "game/modes/question": typeof game_modes_question;
  "game/modes/scale": typeof game_modes_scale;
  "game/modes/shared": typeof game_modes_shared;
  "game/modes/sister": typeof game_modes_sister;
  "game/modes/three": typeof game_modes_three;
  "game/modes/word": typeof game_modes_word;
  "game/moves": typeof game_moves;
  "game/orders": typeof game_orders;
  "game/presence": typeof game_presence;
  "game/quiz": typeof game_quiz;
  "game/roster": typeof game_roster;
  "game/scale": typeof game_scale;
  "game/seating": typeof game_seating;
  "game/sillyPicks": typeof game_sillyPicks;
  "game/social": typeof game_social;
  "game/text": typeof game_text;
  "game/types": typeof game_types;
  "game/typing": typeof game_typing;
  "game/validators": typeof game_validators;
  "game/view": typeof game_view;
  history: typeof history;
  http: typeof http;
  meta: typeof meta;
  packs: typeof packs;
  profiles: typeof profiles;
  readyQuestions: typeof readyQuestions;
  users: typeof users;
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
