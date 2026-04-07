from .efficientnet import get_efficientnet
from .mobilenet import get_mobilenet
from .facenet import get_facenet

def build_model(cfg, num_classes, arch_name):
    fine_tune = cfg['train'].get('fine_tune', True)
    
    if arch_name == 'facenet':
        return get_facenet(num_classes, fine_tune=fine_tune)
    elif arch_name == 'efficientnet_b3':
        return get_efficientnet(num_classes, fine_tune=fine_tune, variant='b3')
    elif arch_name == 'mobilenet_v3_small':
        return get_mobilenet(num_classes, fine_tune=fine_tune)
    
    else:
        raise ValueError(f"Architecture {arch_name} is not supported.")