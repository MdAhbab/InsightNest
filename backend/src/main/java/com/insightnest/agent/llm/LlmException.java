package com.insightnest.agent.llm;

/** Raised when an LLM provider call fails (transport, timeout, non-2xx, empty body). */
public class LlmException extends RuntimeException {

    private final int statusCode;

    public LlmException(String message) {
        super(message);
        this.statusCode = -1;
    }

    public LlmException(int statusCode, String message) {
        super(message);
        this.statusCode = statusCode;
    }

    public LlmException(String message, Throwable cause) {
        super(message, cause);
        this.statusCode = -1;
    }

    public int statusCode() {
        return statusCode;
    }
}
