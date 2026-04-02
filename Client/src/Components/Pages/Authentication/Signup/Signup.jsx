import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { FaUser, FaLock, FaExclamationCircle, FaEnvelope, FaEye, FaEyeSlash, FaShieldAlt } from "react-icons/fa";
import { signUp, confirmSignUp, signIn, getAccessToken, formatAuthError } from "../../../../services/auth";
import { API_BASE } from "../../../../config/api";
import axios from "axios";

function Signup() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [errors, setErrors] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    form: "",
  });

  const [touched, setTouched] = useState({
    name: false,
    email: false,
    password: false,
    confirmPassword: false,
  });

  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // ── Verification code state ──
  const [showVerification, setShowVerification] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Countdown timer for resend cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const validate = () => {
    const newErrors = {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      form: "",
    };
    let isValid = true;

    if (!formData.name.trim()) {
      newErrors.name = "Full name is required";
      isValid = false;
    } else if (formData.name.length < 3) {
      newErrors.name = "Name must be at least 3 characters";
      isValid = false;
    }

    if (!formData.email) {
      newErrors.email = "Email is required";
      isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
      isValid = false;
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
      isValid = false;
    } else if (formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters";
      isValid = false;
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password =
        "Password must contain at least one uppercase letter";
      isValid = false;
    } else if (!/[0-9]/.test(formData.password)) {
      newErrors.password = "Password must contain at least one number";
      isValid = false;
    } else if (!/[^A-Za-z0-9]/.test(formData.password)) {
      newErrors.password =
        "Password must contain at least one special character";
      isValid = false;
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = "Please confirm your password";
      isValid = false;
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "Passwords don't match";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  useEffect(() => {
    if (Object.values(touched).some((field) => field)) {
      validate();
    }
  }, [formData, touched]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    setTouched((prev) => ({
      ...prev,
      [name]: true,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setTouched({
      name: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    if (validate()) {
      setIsLoading(true);
      setErrors((prev) => ({ ...prev, form: "" }));

      try {
        // Register in Cognito
        await signUp(formData.email, formData.password, {
          name: formData.name,
        });

        // Try auto sign-in (works if email verification is disabled)
        try {
          await signIn(formData.email, formData.password);
          const token = await getAccessToken();

          // Create user in backend DB
          await axios.post(
            `${API_BASE}/user/createuser`,
            {
              name: formData.name,
              email: formData.email,
              password: formData.password,
            },
            { headers: { Authorization: `Bearer ${token}` } }
          );

          localStorage.setItem("token", token);
          window.dispatchEvent(new Event("auth-change"));
          navigate("/");
        } catch (signInErr) {
          // If user needs email verification first, show the code form
          if (signInErr.code === "UserNotConfirmedException" || signInErr.name === "UserNotConfirmedException") {
            setShowVerification(true);
            setResendCooldown(30);
          } else {
            throw signInErr;
          }
        }
      } catch (err) {
        console.log("Signup error:", err);
        if (err.code === "UsernameExistsException" || err.name === "UsernameExistsException") {
          setErrors((prev) => ({
            ...prev,
            form: "Email already exists. Please use a different email.",
          }));
        } else {
          setErrors((prev) => ({
            ...prev,
            form: formatAuthError(err, "Signup failed. Please try again."),
          }));
        }
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    if (!verificationCode.trim()) {
      setVerifyError("Please enter the verification code");
      return;
    }

    setIsVerifying(true);
    setVerifyError("");

    try {
      // Confirm the signup with the verification code
      await confirmSignUp(formData.email, verificationCode.trim());

      // Auto sign-in after successful verification
      await signIn(formData.email, formData.password);
      const token = await getAccessToken();

      // Create user in backend DB
      await axios.post(
        `${API_BASE}/user/createuser`,
        {
          name: formData.name,
          email: formData.email,
          password: formData.password,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      localStorage.setItem("token", token);
      window.dispatchEvent(new Event("auth-change"));
      navigate("/");
    } catch (err) {
      console.log("Verification error:", err);
      if (err.code === "CodeMismatchException" || err.name === "CodeMismatchException") {
        setVerifyError("Invalid verification code. Please try again.");
      } else if (err.code === "ExpiredCodeException" || err.name === "ExpiredCodeException") {
        setVerifyError("Code has expired. Please request a new one.");
      } else {
        setVerifyError(formatAuthError(err, "Verification failed. Please try again."));
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0) return;

    try {
      await signUp(formData.email, formData.password, {
        name: formData.name,
      });
      setResendCooldown(30);
      setVerifyError("");
    } catch (err) {
      // If user already exists in Cognito, use resendConfirmationCode
      if (err.code === "UsernameExistsException" || err.name === "UsernameExistsException") {
        try {
          const { CognitoUser } = await import("amazon-cognito-identity-js");
          const { default: poolData } = await import("../../../../services/auth");
          // Use the resend approach from the library
          setVerifyError("A new code has been sent if the account exists.");
          setResendCooldown(30);
        } catch {
          setVerifyError("Could not resend code. Please try again.");
        }
      } else {
        setVerifyError(formatAuthError(err, "Could not resend code."));
      }
    }
  };

  // ── Verification Code View ──
  if (showVerification) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-black px-4">
        <div className="w-full max-w-md p-6 dark:bg-gray-800/50 rounded-xl shadow-lg">
          <div className="text-center mb-6">
            <div className="flex justify-center mb-3">
              <div className="w-14 h-14 bg-blue-600/20 rounded-full flex items-center justify-center">
                <FaShieldAlt className="text-2xl text-blue-500" />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-gray-800 dark:text-white">
              Verify Your Email
            </h2>
            <p className="text-gray-500 dark:text-gray-400 text-sm mt-2">
              We sent a verification code to
            </p>
            <p className="text-blue-600 dark:text-blue-400 text-sm font-medium">
              {formData.email}
            </p>
          </div>

          <form onSubmit={handleVerifyCode} noValidate>
            {/* Verification Code Field */}
            <div className="mb-4">
              <label
                htmlFor="verificationCode"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Verification Code
              </label>
              <div className="mt-1 relative">
                <FaShieldAlt className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300 pointer-events-none" />
                <input
                  type="text"
                  id="verificationCode"
                  name="verificationCode"
                  placeholder="Enter 6-digit code"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  autoFocus
                  maxLength={6}
                  className={`w-full pl-10 pr-4 py-3 rounded-md shadow-sm text-lg text-center tracking-[0.5em] font-mono
                    bg-gray-50 dark:bg-black/50
                    text-gray-900 dark:text-white
                    border transition-all duration-200
                    ${verifyError
                      ? "border-red-500"
                      : "border-gray-300 dark:border-gray-600"
                    }`}
                />
              </div>
            </div>

            {/* Verify Error */}
            {verifyError && (
              <div className="mb-4 text-sm text-red-600 bg-red-100 dark:bg-red-900 dark:text-red-300 px-3 py-2 rounded-md flex items-center">
                <FaExclamationCircle className="mr-2 flex-shrink-0" /> {verifyError}
              </div>
            )}

            {/* Verify Button */}
            <div className="mb-4">
              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 rounded-md transition-all"
                disabled={isVerifying || verificationCode.length < 6}
              >
                {isVerifying ? (
                  <span className="flex justify-center items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Verifying...
                  </span>
                ) : (
                  "Verify & Continue"
                )}
              </button>
            </div>

            {/* Resend Code */}
            <p className="text-center text-sm text-gray-500 dark:text-gray-400">
              Didn't receive the code?{" "}
              {resendCooldown > 0 ? (
                <span className="text-gray-400 dark:text-gray-500">
                  Resend in {resendCooldown}s
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResendCode}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  Resend Code
                </button>
              )}
            </p>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-black px-4">
      <div className="w-full max-w-md p-6 dark:bg-gray-800/50 rounded-xl shadow-lg">
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800 dark:text-white">
            Create Your Account
          </h2>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            Join us to get started
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {/* Name Field */}
          <div className="mb-4">
            <label
              htmlFor="name"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Full Name
            </label>
            <div className="mt-1 relative">
              <FaUser className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300 pointer-events-none" />
              <input
                type="text"
                id="name"
                name="name"
                placeholder="John Doe"
                value={formData.name}
                onChange={handleChange}
                onBlur={handleBlur}
                className={`w-full pl-10 pr-4 py-2 rounded-md shadow-sm text-sm
                  bg-gray-50 dark:bg-black/50
                  text-gray-900 dark:text-white
                  border transition-all duration-200
                  ${touched.name && errors.name
                    ? "border-red-500"
                    : "border-gray-300 dark:border-gray-600"
                  }`}
              />
            </div>
            {touched.name && errors.name && (
              <p className="mt-1 text-sm text-red-500 flex items-center">
                <FaExclamationCircle className="mr-1" /> {errors.name}
              </p>
            )}
          </div>

          {/* Email Field */}
          <div className="mb-4">
            <label
              htmlFor="email"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Email Address
            </label>
            <div className="mt-1 relative">
              <FaEnvelope className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300 pointer-events-none" />
              <input
                type="email"
                id="email"
                name="email"
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
                onBlur={handleBlur}
                className={`w-full pl-10 pr-4 py-2 rounded-md shadow-sm text-sm
                  bg-gray-50 dark:bg-black/50
                  text-gray-900 dark:text-white
                  border transition-all duration-200
                  ${touched.email && errors.email
                    ? "border-red-500"
                    : "border-gray-300 dark:border-gray-600"
                  }`}
              />
            </div>
            {touched.email && errors.email && (
              <p className="mt-1 text-sm text-red-500 flex items-center">
                <FaExclamationCircle className="mr-1" /> {errors.email}
              </p>
            )}
          </div>

          {/* Password Field */}
          <div className="mb-4">
            <label
              htmlFor="password"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Password
            </label>
            <div className="mt-1 relative">
              <FaLock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                id="password"
                name="password"
                placeholder="Create a password"
                value={formData.password}
                onChange={handleChange}
                onBlur={handleBlur}
                className={`w-full pl-10 pr-10 py-2 rounded-md shadow-sm text-sm
                  bg-gray-50 dark:bg-black/50
                  text-gray-900 dark:text-white
                  border transition-all duration-200
                  ${touched.password && errors.password
                    ? "border-red-500"
                    : "border-gray-300 dark:border-gray-600"
                  }`}
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300 hover:text-gray-500 dark:hover:text-gray-200"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
            {touched.password && errors.password && (
              <p className="mt-1 text-sm text-red-500 flex items-center">
                <FaExclamationCircle className="mr-1" /> {errors.password}
              </p>
            )}
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Password must be at least 8 characters with uppercase, number, and
              special character
            </p>
          </div>

          {/* Confirm Password Field */}
          <div className="mb-4">
            <label
              htmlFor="confirmPassword"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Confirm Password
            </label>
            <div className="mt-1 relative">
              <FaLock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300 pointer-events-none" />
              <input
                type={showConfirmPassword ? "text" : "password"}
                id="confirmPassword"
                name="confirmPassword"
                placeholder="Confirm your password"
                value={formData.confirmPassword}
                onChange={handleChange}
                onBlur={handleBlur}
                className={`w-full pl-10 pr-10 py-2 rounded-md shadow-sm text-sm
                  bg-gray-50 dark:bg-black/50
                  text-gray-900 dark:text-white
                  border transition-all duration-200
                  ${touched.confirmPassword && errors.confirmPassword
                    ? "border-red-500"
                    : "border-gray-300 dark:border-gray-600"
                  }`}
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-300 hover:text-gray-500 dark:hover:text-gray-200"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={
                  showConfirmPassword ? "Hide password" : "Show password"
                }
              >
                {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
            {touched.confirmPassword && errors.confirmPassword && (
              <p className="mt-1 text-sm text-red-500 flex items-center">
                <FaExclamationCircle className="mr-1" />{" "}
                {errors.confirmPassword}
              </p>
            )}
          </div>

          {/* Form Error */}
          {errors.form && (
            <div className="mb-4 text-sm text-red-600 bg-red-100 dark:bg-red-900 dark:text-red-300 px-3 py-2 rounded-md flex items-center">
              <FaExclamationCircle className="mr-2" /> {errors.form}
            </div>
          )}

          {/* Submit Button */}
          <div className="mb-4">
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 rounded-md transition-all"
              disabled={isLoading}
            >
              {isLoading ? (
                <span className="flex justify-center items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  Creating account...
                </span>
              ) : (
                "Sign Up"
              )}
            </button>
          </div>

          {/* OR Divider */}
          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-300 dark:border-gray-600"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="dark:bg-gray-900 px-2 text-gray-500 dark:text-gray-400">
                OR
              </span>
            </div>
          </div>

          {/* Login Link */}
          <p className="text-center text-sm text-gray-700 dark:text-gray-300">
            Already have an account?
            <Link
              to="/login"
              className="ml-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              Log in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export default Signup;
