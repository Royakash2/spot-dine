import { Document, model, Schema } from "mongoose";

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: "user" | "admin" | "owner";
  emailVerified: boolean;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true, minlength: 6 },
    phone: { type: String, trim: true, minlength: 6 },
    role: { type: String, enum: ["user", "admin", "owner"], default: "user" },
    emailVerified: { type: Boolean, default: false },
    // Only hashes are stored. The raw token lives in the emailed link.
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    // Incremented when a password is reset, which invalidates older JWTs.
    tokenVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
  },
);
//remove password when converting to Json

UserSchema.set("toJSON", {
  transform: (doc, ret: any) => {
    delete ret.password;
    return ret;
  },
});

export const User = model<IUser>("User", UserSchema);
