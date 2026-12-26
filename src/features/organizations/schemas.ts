import { z } from 'zod';

const date = z.coerce.date();
export const staffRole = z.enum(['teacher', 'editor']);
export type StaffRole = z.output<typeof staffRole>;
export const teachersSchema = z.object({
  teachers: z.array(
    z.object({
      id: z.uuid(),
      username: z.string(),
      email: z.string().nullable(),
      displayName: z.string(),
      disabled: z.boolean(),
      status: z.enum(['pending', 'active']),
      linkedAt: date,
      courses: z.array(z.object({ id: z.uuid(), title: z.string(), role: staffRole })),
    }),
  ),
});
export type Teachers = z.output<typeof teachersSchema>;
export const createdTeacherSchema = teachersSchema.extend({ temporaryPassword: z.string() });
export const staffSchema = z.object({ staff: z.array(z.object({ userId: z.uuid(), displayName: z.string(), role: staffRole })), available: z.array(z.object({ id: z.uuid(), displayName: z.string() })) });
export type Staff = z.output<typeof staffSchema>;
export const myOrganizationsSchema = z.object({ items: z.array(z.object({ id: z.uuid(), displayName: z.string(), status: z.enum(['pending', 'active']), courseCount: z.number(), createdAt: date })) });
export type MyOrganizations = z.output<typeof myOrganizationsSchema>;
export const directorySchema = z.object({ items: z.array(z.object({ id: z.uuid(), username: z.string(), displayName: z.string() })) });
export type Directory = z.output<typeof directorySchema>['items'];
export const classesSchema = z.object({
  classes: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      createdAt: date,
      students: z.array(z.object({ id: z.uuid(), username: z.string(), email: z.string().nullable(), displayName: z.string(), status: z.enum(['pending', 'active']) })),
      courses: z.array(z.object({ id: z.uuid(), title: z.string() })),
    }),
  ),
  courses: z.array(z.object({ id: z.uuid(), title: z.string() })),
});
export type Classes = z.output<typeof classesSchema>;
export const createdStudentSchema = classesSchema.extend({ temporaryPassword: z.string() });
export const myClassesSchema = z.object({ items: z.array(z.object({ id: z.uuid(), name: z.string(), organization: z.string(), status: z.enum(['pending', 'active']), createdAt: date })) });
export type MyClasses = z.output<typeof myClassesSchema>;
export const orgStudentsSchema = z.object({
  items: z.array(z.object({ id: z.uuid(), username: z.string(), displayName: z.string(), classes: z.array(z.object({ id: z.uuid(), name: z.string(), status: z.enum(['pending', 'active']) })) })),
});
export type OrgStudents = z.output<typeof orgStudentsSchema>['items'];
export const studentDirectorySchema = z.object({ items: z.array(z.object({ id: z.uuid(), username: z.string(), displayName: z.string(), connected: z.boolean() })) });
export type StudentDirectory = z.output<typeof studentDirectorySchema>['items'];
export const overviewSchema = z.object({ courses: z.number(), published: z.number(), students: z.number() });
export type Overview = z.output<typeof overviewSchema>;
