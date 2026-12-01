import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { strengthExercises, weightTrend } from "@fit/engines";
import { ErrorResponse, StrengthExercises, StrengthGraph, WeightTrend } from "@fit/shared";
import { z } from "zod";
import { requireAuth, userIdOf } from "../auth";
import { strengthGraph } from "../strength-graph";
import { findWeighIns } from "../weigh-ins";
import { exercisesDone } from "../workouts";

// The signed-in user's Progress: what the charts on the Progress tab draw
export const progressRoutes: FastifyPluginAsyncZod = async (app) => {
  // Every route in this file needs a signed-in user
  app.addHook("preHandler", requireAuth);

  // The weight trend: every Weigh-in oldest first, kg on the wire, and its headline changes. None before onboarding
  app.get("/progress/weight", { schema: { response: { 200: WeightTrend } } }, async (req) =>
    weightTrend(await findWeighIns(userIdOf(req)!)),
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
