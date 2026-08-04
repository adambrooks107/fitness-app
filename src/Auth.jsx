import React, { useState } from "react";
import { supabase } from "./lib/supabase";

export default function Auth() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [message, setMessage] = useState("");

  const send = async () => {
    if (!email.includes("@")) {
      setStatus("error");
      setMessage("That doesn't look like an email address.");
      return;
    }
    setStatus("sending");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      setStatus("error");
      setMessage(error.message);
    } else {
      setStatus("sent");
    }
  };

  return (
    <div className="app">
      <div className="setup">
        <div className="ghost">12</div>
        <p className="eyebrow">Twelve rounds</p>
        <h1 className="display xl">Sign in</h1>

        {status === "sent" ? (
          <>
            <p className="lede">
              Link sent to {email}. Open it on whichever device you want to log from — it signs you in
              and keeps you signed in.
            </p>
            <button className="btn ghost-btn wide" onClick={() => setStatus("idle")}>
              Use a different address
            </button>
          </>
        ) : (
          <>
            <p className="lede">
              Enter your email and you'll get a sign-in link. No password to remember.
            </p>
            <div className="setup-actions">
              <input
                className="auth-input"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setStatus("idle"); }}
                onKeyDown={(e) => e.key === "Enter" && send()}
                aria-label="Email address"
              />
              <button className="btn primary" onClick={send} disabled={status === "sending"}>
                {status === "sending" ? "Sending…" : "Send sign-in link"}
              </button>
              {status === "error" && <p className="auth-err">{message}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
