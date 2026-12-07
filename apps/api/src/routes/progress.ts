import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { strengthExercises } from "@fit/engines";
import { ErrorResponse, GoalCheck, StrengthExercises, StrengthGraph, TrainingLoad, WeightTrend } from "@fit/shared";
import { z } from "zod";
import { requireAuth, userIdOf } from "../auth";
import { findGoalCheck, findWeightTrend } from "../goal-check";
import { strengthGraph } from "../strength-graph";
import { findTrainingLoad } from "../training-load";
import { exercisesDone } from "../workouts";

// The signed-in user's Progress: what the charts on the Progress tab draw
export const progressRoutes: FastifyPluginAsyncZod = async (app) => {
  // Every route in this file needs a signed-in user
  app.addHook("preHandler", requireAuth);

  // The weight trend: every Weigh-in oldest first, kg on the wire, its headline changes and the Goal's Target Rate band.
  // None before onboarding
  app.get("/progress/weight", { schema: { response: { 200: WeightTrend } } }, async (req) =>
    findWeightTrend(userIdOf(req)!),
  );

  // The Goal Check (spec #226 story 37): the verdict on the weight rate against the Goal's Target Rate, or the week
  // with no Weigh-in that stops one. Worked out live. 403 before onboarding
  app.get(
    "/progress/goal-check",
    { schema: { response: { 200: GoalCheck, 403: ErrorResponse } } },
    async (req, reply) => {
      const check = await findGoalCheck(userIdOf(req)!);
      return check === "not-onboarded" ? reply.code(403).send({ error: "finish onboarding first" }) : check;
    },
  );
  // Training Load (spec #246 stories 42 to 48, ADR 0012): Fitness, Recent Load and Form for each day, worked out live;
  // until 4 weeks after the first Workout or Activity, the day it shows from. Advice only
  app.get("/progress/training-load", { schema: { response: { 200: TrainingLoad } } }, async (req) =>
    findTrainingLoad(userIdOf(req)!),
  );

  // The strength graph's Exercises: those with Sets, except ones with no PR (carries), most recently done first
  app.get("/progress/strength", { schema: { response: { 200: StrengthExercises } } }, async (req) => ({
    exercises: strengthExercises(await exercisesDone(userIdOf(req)!)),
  }));

  // One Exercise's strength graph: its best Set from each Workout and the Working Level line, kg on the wire, with the
  // Block starts, deload weeks and the Assessments that tested it. 404 for an Exercise with no graph, such as a carry or
  // an unknown slug
  app.get(
    "/progress/strength/:slug",
    { schema: { params: z.object({ slug: z.string() }), response: { 200: StrengthGraph, 404: ErrorResponse } } },
    async (req, reply) => {
      const graph = await strengthGraph(userIdOf(req)!, req.params.slug);
      return graph ?? reply.code(404).send({ error: "no strength graph for this Exercise" });
    },
  );
};
