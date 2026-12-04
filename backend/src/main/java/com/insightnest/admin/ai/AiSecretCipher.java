package com.insightnest.admin.ai;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;

/**
 * Encrypts and decrypts Admin runtime AI API keys at rest in MySQL using
 * {@code AES/GCM/NoPadding} with a 256-bit key derived via {@code SHA-256}
 * from {@code app.jwt.secret}, and provides safe key masking for all DTOs.
 */
@Component
public class AiSecretCipher {

    private static final Logger log = LoggerFactory.getLogger(AiSecretCipher.class);

    private static final String CIPHER_ALGO = "AES/GCM/NoPadding";
    private static final String VERSION_PREFIX = "v1:";
    private static final int IV_LENGTH_BYTES = 12;
    private static final int GCM_TAG_BITS = 128;

    private final SecretKeySpec secretKey;
    private final SecureRandom secureRandom = new SecureRandom();

    public AiSecretCipher(
            @Value("${app.jwt.secret:dev-secret-change-me-please-use-32-bytes-minimum}") String jwtSecret
    ) {
        String seed = (jwtSecret == null || jwtSecret.isBlank())
                ? "dev-secret-change-me-please-use-32-bytes-minimum"
                : jwtSecret;
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = sha256.digest(seed.getBytes(StandardCharsets.UTF_8));
            this.secretKey = new SecretKeySpec(keyBytes, "AES");
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to initialize AES-256-GCM secret key", ex);
        }
    }

    public String encrypt(String plaintext) {
        if (plaintext == null || plaintext.isBlank()) {
            return null;
        }
        try {
            byte[] iv = new byte[IV_LENGTH_BYTES];
            secureRandom.nextBytes(iv);

            Cipher cipher = Cipher.getInstance(CIPHER_ALGO);
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(plaintext.trim().getBytes(StandardCharsets.UTF_8));

            byte[] combined = new byte[iv.length + encrypted.length];
            System.arraycopy(iv, 0, combined, 0, iv.length);
            System.arraycopy(encrypted, 0, combined, iv.length, encrypted.length);

            return VERSION_PREFIX + Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to encrypt runtime AI key", ex);
        }
    }

    public String decrypt(String ciphertext) {
        if (ciphertext == null || ciphertext.isBlank()) {
            return null;
        }
        try {
            String encoded = ciphertext.startsWith(VERSION_PREFIX)
                    ? ciphertext.substring(VERSION_PREFIX.length())
                    : ciphertext;
            byte[] combined = Base64.getDecoder().decode(encoded);
            if (combined.length <= IV_LENGTH_BYTES + 16) {
                log.warn("Stored AI key ciphertext is shorter than AES-GCM minimum frame; ignoring");
                return null;
            }
            byte[] iv = Arrays.copyOfRange(combined, 0, IV_LENGTH_BYTES);
            byte[] payload = Arrays.copyOfRange(combined, IV_LENGTH_BYTES, combined.length);

            Cipher cipher = Cipher.getInstance(CIPHER_ALGO);
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] plainBytes = cipher.doFinal(payload);
            String out = new String(plainBytes, StandardCharsets.UTF_8).trim();
            return out.isEmpty() ? null : out;
        } catch (Exception ex) {
            log.warn("Unable to decrypt stored AI key (secret may have changed or ciphertext was modified): {}",
                    ex.getMessage());
            return null;
        }
    }

    /**
     * Masks an API key so raw secrets are never serialized in GET/PUT DTOs.
     * Example: {@code "AQ.Ab8RN6xyzMEJw"} -> {@code "AQ.Ab8...MEJw"}.
     */
    public static String maskKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            return null;
        }
        String trimmed = rawKey.trim();
        int len = trimmed.length();
        if (len <= 4) {
            return "****";
        }
        if (len <= 10) {
            return trimmed.substring(0, 2) + "..." + trimmed.substring(len - 2);
        }
        return trimmed.substring(0, 6) + "..." + trimmed.substring(len - 4);
    }
}
