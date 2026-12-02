import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { AssessmentResults, ErrorResponse, LatestAssessment } from "@fit/shared";
import { z } from "zod";
import { requireAuth, userIdOf } from "../auth";
import { findAssessmentResults, findLatestAssessment } from "../assessments";

const NOT_FOUND = { error: "no such assessment" };

// The signed-in user's Assessments, worked out by POST /workouts when a Workout completes one
export const assessmentRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("preHandler", requireAuth);

  app.get("/assessments/latest", { schema: { response: { 200: LatestAssessment } } }, async (req) =>
    findLatestAssessment(userIdOf(req)!),
  );

  // Any Assessment's results (#218): by its id, as a graph marker has it
  app.get(
    "/assessments/:id",
    { schema: { params: z.object({ id: z.uuid() }), response: { 200: AssessmentResults, 404: ErrorResponse } } },
    async (req, reply) =>
      (await findAssessmentResults(userIdOf(req)!, { id: req.params.id })) ?? reply.code(404).send(NOT_FOUND),
  );

  // Or by one of the Workouts it came from, as the Workout's detail in History has it
  app.get(
    "/assessments/by-workout/:workoutId",
    {
      schema: { params: z.object({ workoutId: z.uuid() }), response: { 200: AssessmentResults, 404: ErrorResponse } },
    },
    async (req, reply) =>
      (await findAssessmentResults(userIdOf(req)!, { workoutId: req.params.workoutId })) ??
      reply.code(404).send(NOT_FOUND),
  );
};
