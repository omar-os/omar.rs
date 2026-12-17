export const coordinationSteps = [
  {
    title: "The Agent Team Is Defined",
    summary:
      "The team defines who performs the work and how results move between agents, tools, and artifacts.",
    patch: "patch-r1",
    revision: false,
    nodes: [
      {
        state: "active",
        status: "Configuring",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "idle",
        status: "Ready",
        description: "Creates a patch for the scoped task.",
        result: "Published · pending",
      },
      {
        state: "idle",
        status: "",
        description: "Publishes exactly one declared outcome.",
        result: "Input · patch-r1",
      },
      {
        state: "idle",
        status: "",
        description: "Runs checks against one patch revision.",
        result: "Output · a test report",
      },
      {
        state: "idle",
        status: "",
        description: "Matches patch, review, and test references.",
        result: "Waiting for patch-r1 results",
      },
      {
        state: "idle",
        status: "",
        description: "Patch + review result + test report",
        result: "Waiting for a matched revision",
      },
    ],
  },
  {
    title: "The Coding Agent Begins the Change",
    summary:
      "Build Change receives the scoped task and produces the first example patch reference, patch-r1.",
    patch: "patch-r1",
    revision: false,
    nodes: [
      {
        state: "done",
        status: "Sent",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "active",
        status: "Building",
        description: "Creates a patch for the scoped task.",
        result: "Published · patch-r1",
      },
      {
        state: "idle",
        status: "",
        description: "Publishes exactly one declared outcome.",
        result: "Input · patch-r1",
      },
      {
        state: "idle",
        status: "",
        description: "Runs checks against one patch revision.",
        result: "Output · a test report",
      },
      {
        state: "idle",
        status: "",
        description: "Matches patch, review, and test references.",
        result: "Waiting for patch-r1 results",
      },
      {
        state: "idle",
        status: "",
        description: "Patch + review result + test report",
        result: "Waiting for a matched revision",
      },
    ],
  },
  {
    title: "Review and Tests Run Independently",
    summary:
      "OMAR routes patch-r1 to review_team and test_team. Both instances inspect the same revision.",
    patch: "patch-r1",
    revision: false,
    nodes: [
      {
        state: "done",
        status: "Sent",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "done",
        status: "Published",
        description: "Creates a patch for the scoped task.",
        result: "Published · patch-r1",
      },
      {
        state: "active",
        status: "Reviewing",
        description: "Publishes exactly one declared outcome.",
        result: "Input · patch-r1",
      },
      {
        state: "active",
        status: "Checking",
        description: "Runs checks against one patch revision.",
        result: "Input · patch-r1",
      },
      {
        state: "idle",
        status: "",
        description: "Matches patch, review, and test references.",
        result: "Waiting for patch-r1 results",
      },
      {
        state: "idle",
        status: "",
        description: "Patch + review result + test report",
        result: "Waiting for a matched revision",
      },
    ],
  },
  {
    title: "The Reviewer Requests a Revision",
    summary:
      "The declared revision route returns feedback to Build Change. Earlier test evidence cannot complete a revised package.",
    patch: "patch-r1",
    revision: true,
    nodes: [
      {
        state: "done",
        status: "Sent",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "done",
        status: "Published",
        description: "Creates a patch for the scoped task.",
        result: "Published · patch-r1",
      },
      {
        state: "attention",
        status: "Revision",
        description: "Requests changes through one declared output.",
        result: "revision · requested",
      },
      {
        state: "idle",
        status: "",
        description: "Runs checks against one patch revision.",
        result: "Input · patch-r1",
      },
      {
        state: "idle",
        status: "",
        description: "Matches patch, review, and test references.",
        result: "Waiting for patch-r1 results",
      },
      {
        state: "idle",
        status: "",
        description: "Patch + review result + test report",
        result: "Waiting for a matched revision",
      },
    ],
  },
  {
    title: "A Revised Patch Is Published",
    summary:
      "Build Change publishes patch-r2. Evidence associated with patch-r1 becomes obsolete for the current package.",
    patch: "patch-r2",
    revision: false,
    nodes: [
      {
        state: "done",
        status: "Sent",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "active",
        status: "Rebuilding",
        description: "Revised patch for the scoped task.",
        result: "Published · patch-r2",
      },
      {
        state: "idle",
        status: "",
        description: "Publishes exactly one declared outcome.",
        result: "Waiting for revised patch",
      },
      {
        state: "stale",
        status: "Obsolete",
        description: "Runs checks against one patch revision.",
        result: "Input · patch-r2",
      },
      {
        state: "idle",
        status: "",
        description: "Matches patch, review, and test references.",
        result: "Waiting for patch-r2 results",
      },
      {
        state: "idle",
        status: "",
        description: "Patch + review result + test report",
        result: "Waiting for a matched revision",
      },
    ],
  },
  {
    title: "The Revised Patch Is Checked",
    summary:
      "Review and testing produce new example results that identify patch-r2 as their source revision.",
    patch: "patch-r2",
    revision: false,
    nodes: [
      {
        state: "done",
        status: "Sent",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "done",
        status: "Published",
        description: "Revised patch for the scoped task.",
        result: "Published · patch-r2",
      },
      {
        state: "active",
        status: "Reviewing",
        description: "Publishes exactly one declared outcome.",
        result: "review-r2 · references patch-r2",
      },
      {
        state: "active",
        status: "Checking",
        description: "Runs checks against one patch revision.",
        result: "tests-r2 · references patch-r2",
      },
      {
        state: "idle",
        status: "",
        description: "Matches patch, review, and test references.",
        result: "Waiting for patch-r2 results",
      },
      {
        state: "idle",
        status: "",
        description: "Patch + review result + test report",
        result: "Waiting for a matched revision",
      },
    ],
  },
  {
    title: "The Collector Matches the References",
    summary:
      "Explicit collection code checks that patch-r2, review-r2, and tests-r2 belong together before the final handoff.",
    patch: "patch-r2",
    revision: false,
    nodes: [
      {
        state: "done",
        status: "Sent",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "done",
        status: "Published",
        description: "Revised patch for the scoped task.",
        result: "Published · patch-r2",
      },
      {
        state: "done",
        status: "Accepted",
        description: "Publishes exactly one declared outcome.",
        result: "review-r2 · references patch-r2",
      },
      {
        state: "done",
        status: "Complete",
        description: "Runs checks against one patch revision.",
        result: "tests-r2 · references patch-r2",
      },
      {
        state: "active",
        status: "Matching",
        description: "Matches patch, review, and test references.",
        result: "All references · patch-r2",
      },
      {
        state: "idle",
        status: "",
        description: "Patch + review result + test report",
        result: "Waiting for a matched revision",
      },
    ],
  },
  {
    title: "The Evidence Package Is Ready",
    summary:
      "The current patch, accepted review, and test output are assembled into one package for a developer to inspect.",
    patch: "patch-r2",
    revision: false,
    nodes: [
      {
        state: "done",
        status: "Sent",
        description: "Scoped issue + repository revision",
        result: "Input · example task",
      },
      {
        state: "done",
        status: "Published",
        description: "Revised patch for the scoped task.",
        result: "Published · patch-r2",
      },
      {
        state: "done",
        status: "Accepted",
        description: "Publishes exactly one declared outcome.",
        result: "review-r2 · references patch-r2",
      },
      {
        state: "done",
        status: "Complete",
        description: "Runs checks against one patch revision.",
        result: "tests-r2 · references patch-r2",
      },
      {
        state: "done",
        status: "Matched",
        description: "Matches patch, review, and test references.",
        result: "All references · patch-r2",
      },
      {
        state: "ready",
        status: "Ready",
        description: "Patch + review result + test report",
        result: "Ready for developer inspection",
      },
    ],
  },
];
