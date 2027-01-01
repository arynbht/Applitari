import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Native } from "./native/native";
import { AppliedScreen } from "./screens/applied/applied-screen";
import { SheetScreen } from "./screens/applied/sheet-screen";
import { InterviewScreen } from "./screens/interview/interview-screen";
import { JobsScreen } from "./screens/jobs/jobs-screen";
import { LearnScreen } from "./screens/learn/learn-screen";
import { ImportResume } from "./screens/proof/import-resume";
import { ProofScreen } from "./screens/proof/proof-screen";
import { makePdf } from "./screens/resume/download";
import { ResumeScreen } from "./screens/resume/resume-screen";
import { RolesScreen } from "./screens/roles/roles-screen";
import { RulesScreen } from "./screens/rules/rules-screen";
import { SettingsScreen } from "./screens/settings/settings-screen";
import { LastRun } from "./screens/today/last-run";
import { TodayScreen } from "./screens/today/today-screen";
import { AppContext, sentence } from "./ui/app-context";
import { Problem } from "./ui/notice";
import { useRoute, type Route } from "./ui/route";
import { startBackground } from "./work/background";

const SCREENS: Record<string, (route: Route) => ReactNode> = {
  today: () => (
    <>
      <TodayScreen />
      <LastRun />
    </>
  ),
  jobs: ({ id }) => <JobsScreen key={id} id={id} />,
  applied: () => <AppliedScreen />,
  sheet: () => <SheetScreen />,
  interview: ({ id }) => <InterviewScreen key={id} jobId={id ?? ""} />,
  learn: ({ id }) => <LearnScreen key={id} id={id} />,
  proof: () => <ProofScreen importer={<ImportResume />} />,
  resume: ({ id }) => <ResumeScreen key={id} jobId={id} />,
  settings: () => <SettingsScreen />,
  rules: () => <RulesScreen />,
  roles: () => <RolesScreen />,
};

export function App({ native }: { native: Native }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  const app = useMemo(() => ({ native, version, changed }), [native, version, changed]);
  const [trouble, setTrouble] = useState<string | null>(null);
  useEffect(() => startBackground(native, makePdf, changed, (error) => setTrouble(sentence(error))), [native, changed]);
  const route = useRoute();
  const screen = SCREENS[route.screen] ?? SCREENS.today;
  return (
    <AppContext value={app}>
      {screen?.(route)}
      <Problem>{trouble}</Problem>
    </AppContext>
  );
}
