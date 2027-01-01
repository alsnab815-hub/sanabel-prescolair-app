import { z } from 'zod';

export const educationLevelSchema = z.enum(['PS', 'MS', 'GS']);

export const evaluationItemKindSchema = z.enum([
  'skill',
  'quran_surah',
  'quran_passage',
  'behavior_indicator',
]);

const optionalEmail = z
  .string()
  .trim()
  .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
    message: 'صيغة البريد الإلكتروني غير صحيحة.',
  })
  .default('');

export const loginFormSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.'),
  password: z.string().min(4, 'يرجى إدخال كلمة المرور أو كود الدخول.'),
});

export const teacherFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, 'يرجى إدخال الاسم الكامل للمربية (3 أحرف على الأقل).')
    .max(80),
  email: optionalEmail,
  phone: z.string().trim().max(30).default(''),
  notes: z.string().trim().max(400).default(''),
});

export const classroomFormSchema = z.object({
  nameAr: z.string().trim().min(2, 'يرجى إدخال اسم القسم.').max(80),
  level: educationLevelSchema,
  teacherId: z.string().nullable(),
});

export const childFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, 'يرجى إدخال الاسم الكامل للطفل (3 أحرف على الأقل).')
    .max(80),
  photoUrl: z.string().optional(),
  birthDate: z
    .string()
    .trim()
    .min(1, 'يرجى تحديد تاريخ الميلاد.')
    .refine((val) => !Number.isNaN(new Date(val).getTime()), {
      message: 'تاريخ الميلاد غير صالح.',
    }),
  gender: z.enum(['male', 'female']),
  classroomId: z.string().min(1, 'يرجى اختيار القسم.'),
  guardianName: z.string().trim().max(80).default(''),
  guardianEmail: optionalEmail,
  guardianPhone: z.string().trim().max(30).default(''),
  generalNotes: z.string().trim().max(500).default(''),
});

export const evaluationCategoryFormSchema = z.object({
  nameAr: z.string().trim().min(2, 'يرجى إدخال اسم المجال بالعربية.').max(100),
  nameFr: z.string().trim().max(100).default(''),
  kind: z.enum(['domain', 'subject', 'values']),
  description: z.string().trim().max(300).default(''),
});

export const evaluationItemFormSchema = z.object({
  categoryCode: z.string().min(1, 'يرجى اختيار المجال أو المحور.'),
  kind: evaluationItemKindSchema,
  titleAr: z
    .string()
    .trim()
    .min(2, 'يرجى إدخال عنوان المهارة أو السورة/المقطع.')
    .max(160),
  titleFr: z.string().trim().max(160).optional(),
  description: z.string().trim().max(400).default(''),
  quranReference: z.string().trim().max(80).optional(),
  levels: z
    .array(educationLevelSchema)
    .min(1, 'يرجى اختيار مستوى واحد على الأقل (PS / MS / GS).'),
});

export const periodFormSchema = z.object({
  nameAr: z.string().trim().min(2, 'يرجى إدخال اسم الفترة بالعربية.').max(80),
  nameFr: z.string().trim().max(80).default(''),
  startDate: z.string().trim().min(1, 'حدد تاريخ البداية.'),
  endDate: z.string().trim().min(1, 'حدد تاريخ النهاية.'),
  durationNote: z.string().trim().max(200).default(''),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'أدخل كلمة المرور الحالية.'),
    newPassword: z
      .string()
      .min(6, 'كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'كلمتا المرور غير متطابقتين.',
    path: ['confirmPassword'],
  });
