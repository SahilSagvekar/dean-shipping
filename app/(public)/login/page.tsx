"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePhoneAuth } from "@/hooks/usePhoneAuth";
import { useAuth } from "@/lib/auth-context";
import svgPaths from "../../imports/svg-qkcs8auxd4";

export default function Login() {
  const router = useRouter();
  const { login } = useAuth();
  const { sendOtp, verifyOtp, loading, error } = usePhoneAuth();

  const [loginType, setLoginType] = useState<"user" | "agent" | "admin">("user");
  const [countryCode, setCountryCode] = useState("+1");
  const [mobileNumber, setMobileNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  // OTP state
  const [showOtpInput, setShowOtpInput] = useState(false);
  const [otp, setOtp] = useState("");
  const [apiError, setApiError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    if (!mobileNumber) {
      setApiError("Please enter your mobile number");
      return;
    }

    if (!agreedToTerms) {
      setApiError("Please agree to the terms and conditions");
      return;
    }

    if (loginType === "user") {
      const fullPhoneNumber = `${countryCode}${mobileNumber}`;
      const success = await sendOtp(fullPhoneNumber, "generate-otp-button");

      if (success) {
        setShowOtpInput(true);
      }
    } else {
      // Agent or Admin password login
      if (!password) {
        setApiError("Please enter your password");
        return;
      }

      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            loginType,
            mobileNumber,
            password,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          setApiError(data.error || "Login failed");
          return;
        }

        performLoginSuccess(data);
      } catch (err: any) {
        setApiError(err.message || "Login failed. Please try again.");
      }
    }
  };

  const performLoginSuccess = (data: any) => {
    // Update the auth context (also saves to localStorage) so the app knows
    // the user is logged in immediately, without needing a page reload.
    login(data.token, data.user);

    switch (data.user.role) {
      case "ADMIN":
        router.push("/admin/dashboard");
        break;
      case "AGENT":
        router.push("/cargo-booking");
        break;
      case "USER":
        router.push("/shipment");
        break;
      default:
        // Other staff roles (cashier, dock manager, etc.)
        router.push("/cargo-booking");
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    if (!otp || otp.length !== 6) {
      setApiError("Please enter a valid 6-digit OTP");
      return;
    }

    try {
      const token = await verifyOtp(otp);

      if (!token) {
        setApiError("Invalid OTP. Please try again.");
        return;
      }

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firebaseIdToken: token,
          loginType,
          mobileNumber,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setApiError(data.error || "Login failed");
        return;
      }

      performLoginSuccess(data);
    } catch (err: any) {
      setApiError(err.message || "Login failed. Please try again.");
    }
  };

  const handleResendOTP = async () => {
    setApiError(null);
    const fullPhoneNumber = `${countryCode}${mobileNumber}`;
    await sendOtp(fullPhoneNumber, "generate-otp-button");
  };

  const renderRadioButton = (type: "user" | "agent" | "admin", label: string) => (
    <label className="flex items-center gap-3 cursor-pointer group">
      <div className="relative w-6 h-6 md:w-[27px] md:h-[25px] flex-shrink-0">
        <svg className="w-full h-full" fill="none" viewBox="0 0 27 25">
          <path d={svgPaths.p244c1800} stroke="#296341" strokeWidth="1" />
        </svg>
        {loginType === type && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 md:w-[11px] md:h-[10px]">
            <svg className="w-full h-full" fill="none" viewBox="0 0 11 10">
              <ellipse cx="5.5" cy="5" fill="#296341" rx="5.5" ry="5" />
            </svg>
          </div>
        )}
      </div>
      <input
        type="radio"
        name="loginType"
        value={type}
        checked={loginType === type}
        onChange={() => setLoginType(type)}
        className="sr-only"
      />
      <span className="font-['Inter'] font-medium text-lg md:text-[28px] text-[#296341] group-hover:opacity-80 transition-opacity whitespace-nowrap">
        {label}
      </span>
    </label>
  );

  return (
    <div className="bg-white min-h-screen pt-[100px] md:pt-[135px]">
      <section className="relative py-12 md:py-24">
        <div className="max-w-[1440px] mx-auto px-4 md:px-8">
          <div className="mx-auto w-full max-w-[822px] bg-white border-2 md:border-3 border-[#296341] rounded-xl md:rounded-[10px] px-6 md:px-16 py-10 md:py-12 shadow-sm">
            <h1 className="font-['Inter'] font-bold text-2xl md:text-[35px] text-[#296341] text-center mb-6">
              {showOtpInput ? "Enter OTP" : "Log In"}
            </h1>

            <p className="font-['Inter'] font-medium text-base md:text-[21px] text-black text-center mb-8 md:mb-12">
              {showOtpInput
                ? `Enter the 6-digit code sent to ${countryCode}${mobileNumber}`
                : "Welcome To Dean's Shipping Ltd. | Please Enter Your Details To Login"}
            </p>

            {(error || apiError) && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-600 text-center font-medium text-sm md:text-base">
                  {error || apiError}
                </p>
              </div>
            )}

            {!showOtpInput ? (
              <>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-center gap-6 sm:gap-12 mb-10 md:mb-16">
                  {renderRadioButton("user", "User Login")}
                  {renderRadioButton("agent", "Agent Login")}
                  {renderRadioButton("admin", "Admin Login")}
                </div>

                <form onSubmit={handleLogin} className="space-y-6 md:space-y-8">
                  <div>
                    <label className="block font-['Inter'] font-medium text-xl md:text-[30px] text-black mb-4">
                      Mobile Number<span className="text-red-600">*</span>
                    </label>
                    <div className="flex gap-2">
                      <div className="relative">
                        <select
                          value={countryCode}
                          onChange={(e) => setCountryCode(e.target.value)}
                          className="w-[74px] h-[47px] px-2 border border-black rounded-[5px] font-['Inter'] font-light text-xl md:text-[25px] text-[#585858] appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#296341] bg-white"
                        >
                          <option value="+1">+1</option>
                          <option value="+44">+44</option>
                          <option value="+91">+91</option>
                        </select>
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                          <svg className="w-3 h-3 md:w-4 md:h-4 rotate-180" fill="none" viewBox="0 0 16 16">
                            <path d={svgPaths.p34f8900} fill="#585858" />
                          </svg>
                        </div>
                      </div>
                      <input
                        type="tel"
                        value={mobileNumber}
                        onChange={(e) => setMobileNumber(e.target.value)}
                        placeholder="Enter Mobile Number"
                        className="flex-1 min-w-0 h-[47px] px-4 border border-black rounded-[5px] font-['Inter'] font-light text-xl md:text-[25px] text-[#585858] placeholder:text-[#585858]/50 focus:outline-none focus:ring-2 focus:ring-[#296341]"
                      />
                    </div>
                  </div>

                  {loginType !== "user" && (
                    <div>
                      <label className="block font-['Inter'] font-medium text-xl md:text-[30px] text-black mb-4">
                        Password<span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter Password"
                          className="w-full h-[47px] pl-4 pr-12 border border-black rounded-[5px] font-['Inter'] font-light text-xl md:text-[25px] text-[#585858] placeholder:text-[#585858]/50 focus:outline-none focus:ring-2 focus:ring-[#296341]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-[#296341] focus:outline-none focus:text-[#296341]"
                        >
                          {showPassword ? (
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                          ) : (
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <div className="mt-1 w-[21px] h-[23px] flex-shrink-0 bg-[#d9d9d9] border border-gray-400 rounded flex items-center justify-center">
                        <input
                          type="checkbox"
                          checked={agreedToTerms}
                          onChange={(e) => setAgreedToTerms(e.target.checked)}
                          className="sr-only"
                        />
                        {agreedToTerms && (
                          <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none">
                            <path
                              d="M13.5 4L6 11.5L2.5 8"
                              stroke="#296341"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </div>
                      <span className="font-['Inter'] font-medium text-sm md:text-[20px] text-black">
                        {"By Joining You Agree To The "}
                        <a href="/terms" className="text-[#4c6aff] hover:underline">
                          Terms and Conditions
                        </a>
                      </span>
                    </label>
                  </div>

                  <div className="flex justify-center pt-4">
                    <button
                      id="generate-otp-button"
                      type="submit"
                      disabled={loading}
                      className="w-full max-w-[320px] h-[47px] bg-[#296341] hover:bg-[#1e4d30] disabled:bg-gray-400 transition-colors text-white font-['Inter'] font-medium text-xl md:text-[25px] rounded-[5px] border border-black active:scale-95"
                    >
                      {loading ? "Processing..." : loginType === "user" ? "Generate OTP" : "Log In"}
                    </button>
                  </div>

                  <p className="font-sans font-medium text-lg md:text-[20px] text-black text-center">
                    {"Don't Have An Account? "}
                    <a href="/register" className="text-[#4c6aff] hover:underline">
                      Sign up
                    </a>
                  </p>
                </form>
              </>
            ) : (
              <form onSubmit={handleVerifyOTP} className="space-y-6 md:space-y-8">
                <div>
                  <label className="block font-['Inter'] font-medium text-xl md:text-[30px] text-black mb-4">
                    Enter OTP<span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    maxLength={6}
                    className="w-full h-[47px] px-4 border border-black rounded-[5px] font-['Inter'] font-light text-xl md:text-[25px] text-[#585858] placeholder:text-[#585858]/50 focus:outline-none focus:ring-2 focus:ring-[#296341] text-center tracking-[0.2em] md:tracking-[0.5em]"
                  />
                </div>

                <div className="flex justify-center pt-4">
                  <button
                    type="submit"
                    disabled={loading || otp.length !== 6}
                    className="w-full max-w-[320px] h-[47px] bg-[#296341] hover:bg-[#1e4d30] disabled:bg-gray-400 transition-colors text-white font-['Inter'] font-medium text-xl md:text-[25px] rounded-[5px] border border-black active:scale-95"
                  >
                    {loading ? "Verifying..." : "Verify & Login"}
                  </button>
                </div>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleResendOTP}
                    disabled={loading}
                    className="font-['Inter'] font-medium text-base md:text-[18px] text-[#4c6aff] hover:underline disabled:text-gray-400"
                  >
                    Resend OTP
                  </button>
                </div>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowOtpInput(false);
                      setOtp("");
                      setApiError(null);
                    }}
                    className="font-['Inter'] font-medium text-base md:text-[18px] text-gray-600 hover:underline"
                  >
                    ← Back to Login
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}