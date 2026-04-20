import { Router } from "express";
import { prisma } from "@kit-pulse/database";

export const participateRouter = Router();

participateRouter.get("/:token", async (req, res) => {
  try {
    const interview = await prisma.interview.findUnique({
      where: { inviteToken: req.params.token as string },
      select: {
        id: true,
        participantName: true,
        status: true,
        roomName: true,
        interviewMode: true,
        videoMode: true,
        tavusConversationId: true,
        study: { select: { title: true, objective: true } },
      },
    });

    if (!interview) {
      res.status(404).json({ success: false, error: "Entrevista não encontrada ou link inválido." });
      return;
    }

    if (interview.status === "COMPLETED" || interview.status === "CANCELLED") {
      res.json({
        success: false,
        error: "Esta entrevista já foi encerrada.",
        data: { status: interview.status },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        interviewId: interview.id,
        participantName: interview.participantName,
        roomName: interview.roomName,
        status: interview.status,
        studyTitle: interview.study.title,
        interviewMode: interview.interviewMode,
        videoMode: interview.videoMode,
        tavusConversationId: interview.tavusConversationId,
      },
    });
  } catch (error) {
    console.error("Participate lookup error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});
