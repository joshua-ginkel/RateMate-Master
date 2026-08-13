import importlib
import os
import unittest


class PhoenixTracingBootstrapTest(unittest.TestCase):
    def test_configure_phoenix_bootstrap(self):
        os.environ["PHOENIX_COLLECTOR_ENDPOINT"] = "http://phoenix:6006"
        os.environ["PHOENIX_PROJECT_NAME"] = "ratemate-test"

        try:
            import phoenix_tracing
            module = importlib.reload(phoenix_tracing)
            provider = module.configure_phoenix()
            self.assertIsNotNone(provider)
        finally:
            os.environ.pop("PHOENIX_COLLECTOR_ENDPOINT", None)
            os.environ.pop("PHOENIX_PROJECT_NAME", None)


if __name__ == "__main__":
    unittest.main()
