from Adafruit_IO import Client
import os

class AdafruitClient:
    def __init__(self):
        self.client = Client(
            os.getenv("AIO_USERNAME"),
            os.getenv("AIO_KEY")
        )

    def send(self, value):
        feed = os.getenv("AIO_FEED")
        self.client.send_data(feed, value)