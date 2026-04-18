import { Router, type IRouter } from "express";
import healthRouter from "./health";
import agentsRouter from "./agents";
import orgRouter from "./org";
import feedRouter from "./feed";
import anthropicRouter from "./anthropic";
import settingsRouter from "./settings";

const router: IRouter = Router();

router.use(healthRouter);
router.use(agentsRouter);
router.use(orgRouter);
router.use(feedRouter);
router.use(anthropicRouter);
router.use(settingsRouter);

export default router;
