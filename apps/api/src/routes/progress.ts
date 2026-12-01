import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { WeightTrend } from "@fit/shared";
import { requireAuth, userIdOf } from "../auth";
import { weightTrend } from "../weigh-ins";

// The signed-in user's Progress: what the charts on the Progress tab draw
export const progressRoutes: FastifyPluginAsyncZod = async (app) => {
  // Every route in this file needs a signed-in user
  app.addHook("preHandler", requireAuth);

  // The weight trend: every Weigh-in oldest first, kg on the wire, and its headline changes. None before onboarding
  app.get("/progress/weight", { schema: { response: { 200: WeightTrend } } }, async (req) =>
    weightTrend(userIdOf(req)!),
  );
};
