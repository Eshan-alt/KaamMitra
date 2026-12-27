import type { Express } from "express";
import { and, desc, eq, gt, ilike, isNull, or, sql } from "drizzle-orm";
import { users, jobs, workerProfiles as workers } from "@shared/schema";
import { db } from "./db";
import { z } from "zod";

const filters = z.object({
  mode: z.enum(["jobs", "workers"]),
  q: z.string().trim().max(80).default(""),
  city: z.string().trim().max(80).default(""),
  page: z.coerce.number().int().min(0).max(10000).default(0),
});
const pattern = (term: string) => "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
const size = 12;

export function discovery(app: Express) {
  app.get("/api/discover", async (req, res, next) => {
    const parsed = filters.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({message:"Invalid filters"});
    const {mode, q, city, page} = parsed.data;
    const term = pattern(q);
    try {
      const rows = mode === "jobs"
        ? await db.select({id: jobs.id, title: jobs.title, location: jobs.location,
            category: jobs.category, detail: jobs.wage, duration: jobs.duration})
          .from(jobs).where(and(eq(jobs.isActive,true),
            or(isNull(jobs.expiresAt), gt(jobs.expiresAt,new Date())),
            ilike(jobs.location,pattern(city)),
            or(ilike(jobs.category,term), ilike(jobs.title,term))))
          .orderBy(desc(jobs.createdAt),desc(jobs.id)).limit(size+1).offset(page*size)
        : await db.select({id: users.id, title: users.fullName, category: workers.primarySkill,
            location: sql<string>`case when ${users.locationVisible} then ${users.location} else '' end`})
          .from(workers).innerJoin(users,eq(users.id,workers.userId))
          .where(and(eq(users.userType,"worker"), eq(workers.isAvailable,true),
            city ? and(eq(users.locationVisible,true),ilike(users.location,pattern(city))) : undefined,
            or(ilike(workers.primarySkill,term),ilike(users.fullName,term))))
          .orderBy(desc(workers.averageRating),desc(users.id)).limit(size+1).offset(page*size);
      res.json({items: rows.slice(0,size), more: rows.length > size});
    } catch (error) { next(error); }
  });
}
