import yaml
import os
def load_config(path="./conf/config.yaml"):
    if not os.path.exists(path):
        raise FileNotFoundError(f"Cannot find config file at {path}")
    
    with open(path, "r", encoding="utf-8") as f:
        config = yaml.safe_load(f)
    print(f"Config loading successfully at {path}")
    return config