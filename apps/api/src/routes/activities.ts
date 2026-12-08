import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { ActivitiesQuery, Activity, ActivityChange, ActivityUpload, endsBy, ErrorResponse } from "@fit/shared";
import { localDateOf } from "@fit/engines";
import { z } from "zod";
import { changeActivity, createActivity, deleteActivity, findActivities, findActivity } from "../activities";
import { requireAuth, userIdOf } from "../auth";
import { badRequest } from "../bad-request";
import { requireLoggableDate } from "../loggable-date";
import { rebuildAfterChange, rebuildAfterUpload } from "../planned-workouts";
import { findOnboardedUser } from "../users";

const ActivityParams = z.object({ id: z.uuid() });
const WHAT = "An Activity";

// The Rest Day and Fatigue read an Activity's end, its kcal, Conditioning Minutes and the Day Summary its date, so the
// end must fall on that date in the user's timezone
function requireEndOnDate({ date, endedAt }: { date: string; endedAt: string }, timeZone: string | undefined) {
  if (localDateOf(new Date(endedAt), timeZone ?? "UTC") !== date) {
    throw badRequest("An Activity must end on its day");
  }
}

// The signed-in user's Activities (ADR 0012), kept like History (ADR 0001). Each create, edit and delete rebuilds the
// Planned Workout as a Workout upload does (ADR 0003)
export const activityRoutes: FastifyPluginAsyncZod = async (app) => {
  // Every route in this file needs a signed-in user
  app.addHook("preHandler", requireAuth);

  // History's Activities, newest first by end time. Pass the last Activity's endedAt and id as before and beforeId for
  // the next page, as for GET /workouts
  app.get(
    "/activities",
    { schema: { querystring: ActivitiesQuery, response: { 200: z.array(Activity) } } },
    async (req) => findActivities(userIdOf(req)!, req.query),
  );

  // Idempotent on the phone-generated id: 201 when stored, 200 with the stored Activity when it was already uploaded.
  // 403 before onboarding. 400 for a day outside the loggable days as of when it was logged, so a Pending Activity
  // uploading late is taken, as a Pending Workout is, or an end that isn't on that day
  app.post(
    "/activities",
    { schema: { body: ActivityUpload, response: { 200: Activity, 201: Activity, 403: ErrorResponse } } },
    async (req, reply) => {
      const clerkUserId = userIdOf(req)!;
      const user = await findOnboardedUser(clerkUserId);
      if (!user) return reply.code(403).send({ error: "finish onboarding first" });
      requireLoggableDate(req.body.date, user.timeZone, WHAT, new Date(req.body.loggedAt));
      requireEndOnDate(req.body, user.timeZone);
      const { activity, created, uploadedAt } = await createActivity(clerkUserId, req.body);
      // A failure fails the upload, though the Activity is stored: the phone keeps it Pending and its retry (the 200
      // case) rebuilds unless a plan newer than it has counted it
      await rebuildAfterUpload(clerkUserId, user, { created, uploadedAt });
      return reply.code(created ? 201 : 200).send(activity);
    },
  );

  // 200 with the edited Activity. 400 for a day outside the loggable days now, or an end in the future or not on that
  // day; 404 when it isn't this user's or doesn't exist
  app.put(
    "/activities/:id",
    { schema: { params: ActivityParams, body: ActivityChange, response: { 200: Activity, 404: ErrorResponse } } },
    async (req, reply) => {
      const clerkUserId = userIdOf(req)!;
      const user = await findOnboardedUser(clerkUserId);
      if (!user || !(await findActivity(clerkUserId, req.params.id))) {
        return reply.code(404).send({ error: "activity not found" });
      }
      requireLoggableDate(req.body.date, user.timeZone, WHAT);
      requireEndOnDate(req.body, user.timeZone);
      if (!endsBy(req.body, new Date())) throw badRequest("The end can't be in the future");
      const changed = await changeActivity(clerkUserId, req.params.id, req.body);
      if (!changed) return reply.code(404).send({ error: "activity not found" });
      await rebuildAfterChange(clerkUserId);
      return changed;
    },
  );

  // 204 when deleted, after rebuilding the Planned Workout without it; 404 when it isn't this user's or doesn't exist
  app.delete(
    "/activities/:id",
    { schema: { params: ActivityParams, response: { 204: z.null(), 404: ErrorResponse } } },
    async (req, reply) => {
      const clerkUserId = userIdOf(req)!;
      if (!(await deleteActivity(clerkUserId, req.params.id))) {
        return reply.code(404).send({ error: "activity not found" });
      }
      await rebuildAfterChange(clerkUserId);
      return reply.code(204).send(null);
    },
  );
};
