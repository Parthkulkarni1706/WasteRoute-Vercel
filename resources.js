// Resource paths shared by the React client and Express router.
// IDs stay in JSON bodies, including for retired records kept for reporting.
export const resources = {
  profile: ["PATCH", "/profile"],
  report: ["POST", "/reports"],
  feedback: ["POST", "/reports/feedback"],
  reopen: ["POST", "/reports/reopen"],
  review: ["PATCH", "/reports/review"],
  driver: ["POST", "/drivers"],
  invite: ["POST", "/drivers/invitations"],
  toggle: ["PATCH", "/users/access"],
  bin: ["POST", "/points"],
  vehicle: ["POST", "/vehicles"],
  retire: ["POST", "/retirements"],
  preview: ["POST", "/routes/preview"],
  dispatch: ["POST", "/routes"],
  start: ["PATCH", "/routes/start"],
  cancel: ["PATCH", "/routes/cancel"],
  collect: ["POST", "/collections"],
  blocked: ["POST", "/collections/blocked"],
};
