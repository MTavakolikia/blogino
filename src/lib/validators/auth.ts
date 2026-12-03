import * as z from "zod";

/** Login only checks presence — existing accounts may predate any policy. */
export const loginSchema = z.object({
    email: z.string().trim().min(1, "Enter your email address").email("Enter a valid email address"),
    password: z.string().min(1, "Enter your password"),
});
export type LoginFormData = z.infer<typeof loginSchema>;

export const PASSWORD_MIN_LENGTH = 8;

const strongPassword = z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
    .regex(/[a-zA-Z]/, "Include at least one letter")
    .regex(/\d/, "Include at least one number");

/** The four fields the server actually stores. */
export const registerInputSchema = z.object({
    firstName: z.string().trim().min(1, "First name is required").max(80),
    lastName: z.string().trim().min(1, "Last name is required").max(80),
    email: z.string().trim().min(1, "Enter your email address").email("Enter a valid email address"),
    password: strongPassword,
});
export type RegisterInput = z.infer<typeof registerInputSchema>;

export const registerSchema = z
    .object({
        firstName: z.string().trim().min(1, "First name is required").max(80),
        lastName: z.string().trim().min(1, "Last name is required").max(80),
        email: z.string().trim().min(1, "Enter your email address").email("Enter a valid email address"),
        password: strongPassword,
        confirmPassword: z.string().min(1, "Confirm your password"),
        acceptTerms: z
            .boolean()
            .refine((value) => value, "Please accept the terms to continue"),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: "Passwords don’t match",
        path: ["confirmPassword"],
    });
export type RegisterFormData = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
    email: z.string().trim().min(1, "Enter your email address").email("Enter a valid email address"),
});
export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
    .object({
        password: strongPassword,
        confirmPassword: z.string().min(1, "Confirm your password"),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: "Passwords don’t match",
        path: ["confirmPassword"],
    });
export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
    .object({
        currentPassword: z.string().min(1, "Enter your current password"),
        newPassword: strongPassword,
        confirmPassword: z.string().min(1, "Confirm your new password"),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: "Passwords don’t match",
        path: ["confirmPassword"],
    });
export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;
