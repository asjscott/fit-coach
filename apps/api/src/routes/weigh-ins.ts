import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { bodyWeightKg, ErrorResponse, LocalDate, User, waistCmOf, WeighInUpload } from "@fit/shared";
import { z } from "zod";
import { requireAuth, userIdOf } from "../auth";
import { keepTodaysTargets } from "../daily-targets";
import { requireLoggableDate } from "../loggable-date";
import { recalculateMeasuredTdee } from "../measured-tdee";
import { findUser } from "../users";
import { keepWeighIn } from "../weigh-ins";
import { userResponse } from "./users";

const DateParams = z.object({ date: LocalDate });

// The signed-in user's Weigh-ins, at most one a day. The latest by date comes back on the user, which is how the phone
// reads it
export const weighInRoutes: FastifyPluginAsyncZod = async (app) => {
  // Every route in this file needs a signed-in user
  app.addHook("preHandler", requireAuth);

  // Keeps this as the day's Weigh-in, replacing any the day has, and responds with the whole user. The date must be
  // today or one of the 6 days before it in the user's timezone (400), and the user onboarded (403)
  app.put(
    "/weigh-ins/:date",
    {
      schema: {
        params: DateParams,
        body: WeighInUpload,
        response: { 200: User, 403: ErrorResponse },
      },
    },
    async (req, reply) => {
      const clerkUserId = userIdOf(req)!;
      const { date } = req.params;
      const user = await findUser(clerkUserId);
      if (!user?.onboardedAt) return reply.code(403).send({ error: "finish onboarding first" });
      requireLoggableDate(date, user.timeZone, "A Weigh-in");
      // The exact kg and cm of what was entered, as onboarding stores it, so 180 lb reads back as 180 lb and 34 in as
      // 34 in
      const { weight, unit, waist, bodyFatPercent } = req.body;
      await keepWeighIn(clerkUserId, date, {
        kg: bodyWeightKg(weight, unit),
        waistCm: waist === undefined ? undefined : waistCmOf(waist, unit),
        bodyFatPercent,
      });
      // Measured TDEE first, as today's targets start from it
      await recalculateMeasuredTdee((await findUser(clerkUserId))!);
      await keepTodaysTargets(clerkUserId);
      return userResponse((await findUser(clerkUserId))!);
    },
  );
};
