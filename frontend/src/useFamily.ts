import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { Family } from "./api";
import { ApiError, api } from "./api";

/**
 * Loads the family for whoever is looking: a member via their private link
 * (/m/:token/...) or the signed-in owner. Sends signed-out owners to /login.
 */
export function useFamily() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [family, setFamily] = useState<Family | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      if (token) {
        setFamily(await api.openLink(token));
        return;
      }
      const me = await api.me();
      if (!me || me.kind !== "owner") {
        navigate("/", { replace: true });
        return;
      }
      if (me.family_id == null) throw new ApiError(404, "No family yet.");
      setFamily(await api.family(me.family_id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load. Check your internet and try again.");
    }
  }, [token, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const base = token ? `/m/${token}` : "";
  const isOwner = family?.you.kind === "owner";
  return { family, setFamily, error, reload: load, base, isOwner, token };
}
