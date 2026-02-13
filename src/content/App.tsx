/**
 * SafePrompt — Content Script App Shell
 * Renders the floating widget, secure send button, and response observer.
 */
import FloatingWidget from "./components/FloatingWidget";
import SecureSendButton from "./components/SecureSendButton";
import { useResponseObserver } from "./hooks/useResponseObserver";

export default function App() {
  // Start the response observer (auto-unmasks AI replies)
  useResponseObserver();

  return (
    <>
      <FloatingWidget />
      <SecureSendButton />
    </>
  );
}
