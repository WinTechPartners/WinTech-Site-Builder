// The optional shared app password, kept per-browser and sent on API calls.
const KEY = "cinematic:app-password";

export const getPassword = () => {
  try {
    return window.localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
};

export const setPassword = (value) => {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // private mode; the password just will not persist
  }
};

export const authHeaders = () => {
  const pw = getPassword();
  return pw ? { "x-app-password": pw } : {};
};
