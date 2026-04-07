import os
import sys
import glob
import random
import shutil

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from conf.config import load_config
from utils.global_set_seed import global_set_seed
from dataset.preprocessing import process_all_data

def get_dynamic_classes(data_dir):
    if not os.path.exists(data_dir):
        return []
        
    ignored_folders = {"processed_images", "lfw"}
    classes = [d for d in os.listdir(data_dir) 
               if os.path.isdir(os.path.join(data_dir, d)) and d not in ignored_folders]
    
    if "Unknown" not in classes:
        classes.append("Unknown")
        
    return sorted(classes)

def prepare_unknown_from_lfw(cfg):
    lfw_dir = os.path.join(cfg['data']['src_dir'], "Unknown", "lfw")
    out_dir = cfg['data']['out_dir']
    
    if not os.path.exists(lfw_dir):
        print(f"[WARN] LFW directory not found at {lfw_dir}. Skipping Unknown class.")
        return

    train_count = cfg['data']['train_count']
    val_count = cfg['data']['val_count']
    test_count = cfg['data']['test_count']
    total_needed = train_count + val_count + test_count

    all_images = glob.glob(os.path.join(lfw_dir, "**", "*.jpg"), recursive=True)
    
    if len(all_images) < total_needed:
        print(f"[ERROR] Not enough LFW images. Found {len(all_images)}, need {total_needed}.")
        return

    print(f"Found {len(all_images)} LFW images")
    
    random.seed(cfg['train']['seed'])
    random.shuffle(all_images)

    splits = {
        "train": all_images[:train_count],
        "val": all_images[train_count : train_count + val_count],
        "test": all_images[train_count + val_count : total_needed]
    }

    for split_name, img_paths in splits.items():
        split_dir = os.path.join(out_dir, split_name, "Unknown")
        os.makedirs(split_dir, exist_ok=True)
        
        for i, img_path in enumerate(img_paths):
            new_name = f"img_{i:05d}.jpg"
            shutil.copy2(img_path, os.path.join(split_dir, new_name))
            
    print("Unknown class prepared from LFW.")

def main():
    cfg = load_config("conf/config.yaml")
    global_set_seed(cfg['train']['seed'])
    
    src_dir = cfg['data']['src_dir']
    dynamic_classes = get_dynamic_classes(src_dir)
    
    if not dynamic_classes:
        print(f"Cannot find any folder at {src_dir}")
        return
        
    print(f"Auto-detected {len(dynamic_classes)} classes: {dynamic_classes}")

    standard_classes = [c for c in dynamic_classes if c != "Unknown"]
    cfg['data']['classes'] = standard_classes
    
    print("Processing standard video classes...")
    process_all_data(cfg)
    
    cfg['data']['classes'] = dynamic_classes
    
    prepare_unknown_from_lfw(cfg)

if __name__ == "__main__":
    main()