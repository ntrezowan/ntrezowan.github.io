---
title: "Building F5 in AWS with CloudFormation"
date: 2019-10-14
draft: false
description: "Building a load balancer in the cloud by hand takes many steps, and no two builds come out the same. Here I use a CloudFormation template to build an F5 in AWS, with its network, license and modules set up in one repeatable step, and limit who can reach it."
---

### Environment
F5 CloudFormation templates = v5.0.2  
BIG-IP = 14.1 (BYOL)  
Network interfaces = 6 (management, external, internal and three additional)

---

### A. Prerequisites
1. A VPC with one subnet for each network interface. The management and external subnets need a route to the internet, because F5 downloads its cloud libraries and activates the license during the build.

2. An EC2 Key Pair to SSH to F5. Here it is `f5-aws`.

3. An F5 license key. With BYOL (Bring Your Own License) you use a license that you already purchased from F5. If you want to be charged based on usage, use the PAYG (Pay As You Go) template and you will not need a key.

---

### B. Get the CloudFormation template
1. Go to [https://github.com/F5Networks/f5-aws-cloudformation](https://github.com/F5Networks/f5-aws-cloudformation) and select the release from `Tags`. Do not use the `master` branch, because it changes with every release.

2. Browse to `supported/standalone/n-nic/existing-stack/byol` and save `f5-existing-stack-byol-n-nic-bigip.template`. This template builds one F5 in an existing VPC. There are also templates for a failover pair and for auto scaling under `supported`.

3. The template already has the AMI IDs of its default BIG-IP version. If you want a different version;  
    a) Check `aws-bigip-version-matrix.md` to find which release of the template supports that version  
    b) Go to the `AMI Maps` folder, open the version and copy the JSON of either BYOL or PAYG  
    c) Open the template, search for `BigipRegionMap` and replace it with the JSON you copied  

---

### C. Create the stack
1. Go to `AWS Management Console > CloudFormation` and click on `Create Stack`. Choose `Upload a template file`, upload the template and click `Next`.

2. Configure the network as following;
```
Stack Name = f5-cf
VPC = vpc-xxxxxxxx (VPC where F5 will reside)
Management Subnet AZ1 = subnet-aaaaaaaa
Subnet1 in AZ1 = subnet-bbbbbbbb (external)
Subnet2 in AZ1 = subnet-cccccccc (internal)
Number Of Additional NICs = 3
Additional NIC Location = subnet-dddddddd,subnet-eeeeeeee,subnet-ffffffff
Provision Public IP addresses for the BIG-IP interfaces = No
```
All the subnets must be in the same Availability Zone. Each additional interface needs its own subnet, and there should be no space between the subnet IDs. `Provision Public IP` is `Yes` by default, so change it to `No` unless F5 has to be reachable from the internet.

3. Configure the instance as following;
```
BIG-IP Image Name = AllTwoBootLocations
AWS Instance Size = m5.4xlarge
License Key 1 = XXXXX-XXXXX-XXXXX-XXXXX-XXXXXXX
SSH Key = f5-aws
Source Address(es) for Management Access = 10.0.1.0/28
Source Address(es) for Web Application Access (80/443) = 10.0.0.0/16
NTP Server = ntp1.example.com
Timezone (Olson) = US/Eastern
BIG-IP Modules = ltm:nominal,asm:nominal
```
where;  
`BIG-IP Image Name` - `Two` boot locations are needed if you plan to upgrade F5 later. `All` can run every module and `LTM` can only run LTM  
`AWS Instance Size` - the instance type decides how many interfaces you can have. `m5.4xlarge` supports up to 8  
`Management Access` - only these addresses can reach SSH and the Configuration Utility. Never use `0.0.0.0/0` here  
`Web Application Access` - only these addresses can reach the applications behind F5  

4. Click `Next`, review the settings and click `Create stack`. If it fails, check the `Events` tab of the stack to see which resource caused it.

---

### D. Verify the build
1. When the stack shows `CREATE_COMPLETE`, the EC2 instance `Big-IP: f5-cf` is running, but F5 is still configuring itself. Find the management IP from the `Outputs` tab or from the EC2 instance, then SSH to it;
```
# ssh -i f5-aws.pem admin@MANAGEMENT_IP
```

2. Set a password for `admin` so that you can log in to the Configuration Utility;
```
(tmos)# modify auth password admin
(tmos)# save sys config
```

3. Check the license, modules, VLANs and self IPs. The template has created one VLAN and one self IP for each interface except management;
```
(tmos)# show sys license
(tmos)# list sys provision
(tmos)# list net vlan
(tmos)# list net self
```

4. If something is missing, check the logs of the build from bash;
```
# ls /var/log/cloud/aws/
# tail /var/log/cloud/aws/onboard.log
```

5. Browse to `https://MANAGEMENT_IP`, log in as `admin` and start creating virtual servers.

---

### Things to know
* This is a single F5, so an outage of the instance or its Availability Zone is an outage of the applications behind it. Use one of the failover templates for production.

* Deleting the stack also deletes the F5 and its disk. Turn on `Termination protection` for the stack, and keep a UCS backup outside of the instance.

* The template does not have an option to encrypt the disk. If you need encryption, build your own encrypted image with [f5-bigip-image-generator](https://github.com/f5devcentral/f5-bigip-image-generator) and put its AMI ID in `Custom Image Id`.

* Before you stop the instance from AWS, save the configuration and shut down F5 from bash;
```
# tmsh save sys config
# shutdown -h now
```
