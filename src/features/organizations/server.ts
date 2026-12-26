import 'server-only';
import { authedFetch } from '@/lib/session';
import { classesSchema, myClassesSchema, orgStudentsSchema, myOrganizationsSchema, overviewSchema, staffSchema, teachersSchema } from './schemas';

export const getOrganizationTeachers = () => authedFetch('/api/v1/organization/teachers', teachersSchema);
export const getCourseStaff = (courseId: string) => authedFetch(`/api/v1/courses/${encodeURIComponent(courseId)}/staff`, staffSchema);
export const getMyOrganizations = () => authedFetch('/api/v1/me/organizations', myOrganizationsSchema);
export const getOrganizationOverview = () => authedFetch('/api/v1/organization/overview', overviewSchema);
export const getOrganizationClasses = () => authedFetch('/api/v1/organization/classes', classesSchema);
export const getMyClasses = () => authedFetch('/api/v1/me/classes', myClassesSchema);
export const getOrganizationStudents = () => authedFetch('/api/v1/organization/students', orgStudentsSchema);
